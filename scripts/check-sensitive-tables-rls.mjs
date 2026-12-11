#!/usr/bin/env node
/**
 * check-sensitive-tables-rls.mjs  (Q05 — testes P0 de RLS que nunca rodavam)
 *
 * Dois testes P0 viviam como `it.skip` sem corpo em
 * tests/p0/rls-data-integrity.test.ts ("orders: anonimo nao lista orders" e
 * "companies: RLS bloqueia CNPJ/contatos sem auth"). O motivo declarado era
 * "exige seed + execucao real" — mas a garantia que importa e estrutural e
 * cabe inteira nas migrations: RLS habilitado, nenhuma policy de escrita
 * alcancavel por anon e nenhuma policy de SELECT final alcancavel por anon.
 *
 * As migrations sao reduzidas a ESTADO FINAL (ordem lexicografica = ordem de
 * aplicacao): CREATE/ALTER POLICY atualiza, DROP POLICY remove. Isso evita
 * falso positivo de policy ja dropada e falso negativo de policy dentro de
 * `DO $$ ... $$`.
 *
 * Onde a permissao de anon e INTENCIONAL (ex.: aprovacao publica de orcamento
 * por token), a policy e declarada por tabela em
 * .security/sensitive-tables-rls.json com o motivo — declaracao que nao
 * corresponde a policy existente tambem falha (nada de allowlist morta).
 *
 * Fonte dos dados (P1 docs/pendencias/_p1-revalidado-2026-12-02.md: o gate
 * lia só arquivo, nunca o banco vivo — exatamente o ponto cego que deixou a
 * tautologia de RLS (ACH-013) passar sem ser pega): quando
 * SUPABASE_ACCESS_TOKEN/SUPABASE_PROJECT_REF (ou
 * VITE_SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY) estão presentes — como em
 * ci.yml —, o gate consulta `pg_policies`/`pg_class` ao vivo (mesmo caminho
 * de scripts/check-ddl-out-of-band.mjs) e usa ESSE estado como fonte
 * primária: pega policy ou `cron.job` criado direto no banco fora de
 * migration, que a reconstrução por arquivo nunca veria. Sem credenciais
 * (PR de fork sem segredos, execução local) cai para a reconstrução por
 * arquivo abaixo — comportamento 100% preservado, nenhuma regressão para
 * quem já passava nesse caminho.
 *
 * Uso:
 *   node scripts/check-sensitive-tables-rls.mjs           # gate
 *   node scripts/check-sensitive-tables-rls.mjs --json    # saida maquina
 *
 * Exit codes: 0 (passed), 1 (violacao), 2 (config ilegivel/vazia)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { hasLiveSupabaseConfig, querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const CONFIG_PATH = path.join(ROOT, '.security', 'sensitive-tables-rls.json');

/** Remove comentarios de linha para nao casar POLICY dentro de texto explicativo. */
export function stripLineComments(sql) {
  return sql
    .split('\n')
    .map((line) => {
      const idx = line.indexOf('--');
      return idx === -1 ? line : line.slice(0, idx);
    })
    .join('\n');
}

/** Fim de um statement: primeiro `;` fora de string literal simples (contas com ''). */
export function statementEnd(sql, start) {
  let inString = false;
  for (let i = start; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inString && sql[i + 1] === "'") i += 1;
      else inString = !inString;
    } else if (ch === ';' && !inString) return i;
  }
  return sql.length;
}

/**
 * Classifica quem a policy alcanca. Sem `TO` a policy vale para PUBLIC
 * (que inclui anon) — por isso o default e 'public'.
 */
export function parsePolicyRole(statement) {
  const toMatch = statement.match(/\bTO\s+([\s\S]+?)(?:\bUSING\b|\bWITH\s+CHECK\b|;|$)/i);
  if (!toMatch) return 'public';
  const roles = toMatch[1]
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .split(',')
    .map((r) => r.trim().replace(/"/g, ''))
    .filter(Boolean);
  if (roles.length === 0) return 'public';
  if (roles.every((r) => r === 'authenticated' || r === 'service_role')) return 'authenticated';
  return roles.some((r) => r === 'anon' || r === 'public' || r === 'all') ? 'anon' : 'authenticated';
}

const POLICY_RE = /\b(?:CREATE|ALTER)\s+POLICY\s+("([^"]+)"|[A-Za-z0-9_]+)\s+ON\s+public\.([A-Za-z0-9_]+)/gi;
const DROP_RE = /\bDROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?("([^"]+)"|[A-Za-z0-9_]+)\s+ON\s+public\.([A-Za-z0-9_]+)/gi;
const RLS_RE =
  /\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?public\.([A-Za-z0-9_]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;

/**
 * Reduz o corpus de migrations ao estado final por tabela.
 * @returns {Map<string, {rlsOn:boolean, policies:Map<string,{name:string,role:string,ops:string,file:string}>}>}
 */
export function reduceSchema(files) {
  const state = new Map();
  const get = (table) => {
    const key = table.toLowerCase();
    if (!state.has(key)) state.set(key, { rlsOn: false, policies: new Map() });
    return state.get(key);
  };

  for (const { file, sql } of files) {
    const clean = stripLineComments(sql);

    for (const m of clean.matchAll(RLS_RE)) get(m[1]).rlsOn = true;

    for (const m of clean.matchAll(DROP_RE)) {
      get(m[3]).policies.delete((m[2] ?? m[1]).replace(/"/g, '').toLowerCase());
    }

    for (const m of clean.matchAll(POLICY_RE)) {
      const end = statementEnd(clean, m.index);
      const body = clean.slice(m.index, end);
      const name = (m[2] ?? m[1]).replace(/"/g, '');
      const opMatch = body.match(/\bFOR\s+(SELECT|INSERT|UPDATE|DELETE|ALL)\b/i);
      get(m[3]).policies.set(name.toLowerCase(), {
        name,
        role: parsePolicyRole(body),
        ops: opMatch ? opMatch[1].toUpperCase() : 'ALL',
        file,
      });
    }
  }
  return state;
}

const COVERS_SELECT = new Set(['SELECT', 'ALL']);
const COVERS_WRITE = new Set(['INSERT', 'UPDATE', 'DELETE', 'ALL']);

export function loadMigrations(dir = MIGRATIONS_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ file: f, sql: readFileSync(path.join(dir, f), 'utf8') }));
}

export function checkTable(
  state,
  { table, anon_token_select_policies: anonTokenSelect = [], anon_write_policies: anonWrite = [] },
) {
  const entry = state.get(table.toLowerCase());
  if (!entry) {
    return {
      table,
      rlsOn: false,
      policyCount: 0,
      anonReachable: [],
      violations: [`public.${table}: nenhuma policy ou RLS encontrado nas migrations`],
    };
  }
  const violations = [];
  if (!entry.rlsOn) violations.push(`public.${table}: ENABLE ROW LEVEL SECURITY nunca aplicado`);

  const nameOf = (entry) => (typeof entry === 'string' ? entry : entry?.policy).toLowerCase();
  const tokenSet = new Set(anonTokenSelect.map(nameOf));
  const writeSet = new Set(anonWrite.map(nameOf));
  const anonReachable = [];
  let hasScopedSelect = false;

  for (const [key, p] of entry.policies) {
    if (p.role === 'authenticated') {
      if (COVERS_SELECT.has(p.ops)) hasScopedSelect = true;
      continue;
    }
    anonReachable.push(p.name);
    if (COVERS_SELECT.has(p.ops) && tokenSet.has(key)) continue;
    if (COVERS_WRITE.has(p.ops) && writeSet.has(key)) continue;
    const kind = COVERS_SELECT.has(p.ops) ? 'SELECT' : 'escrita';
    violations.push(
      `public.${table}: policy "${p.name}" (${kind}, ${p.file}) alcanca ${p.role}` +
        (p.role === 'public' ? ' — TO ausente vale para PUBLIC, que inclui anon' : '') +
        ' e nao esta declarada em .security/sensitive-tables-rls.json',
    );
  }
  if (entry.policies.size > 0 && !hasScopedSelect) {
    violations.push(`public.${table}: nenhuma policy de SELECT restrita a authenticated`);
  }
  for (const key of [...tokenSet, ...writeSet]) {
    if (!entry.policies.has(key)) {
      violations.push(
        `public.${table}: "${key}" declarada em sensitive-tables-rls.json nao existe mais como policy final — remova a declaracao`,
      );
    }
  }
  return { table, rlsOn: entry.rlsOn, policyCount: entry.policies.size, anonReachable, violations };
}

/**
 * Classifica roles vivos de pg_policies.roles (array; `{public}` quando a
 * policy não tem `TO` explícito — mesma semântica de parsePolicyRole, só que
 * a partir do array já resolvido pelo Postgres em vez de regex sobre SQL.
 */
export function classifyLiveRoles(roles) {
  const lower = (roles ?? []).map((r) => String(r).toLowerCase());
  if (lower.length === 0) return 'public';
  if (lower.every((r) => r === 'authenticated' || r === 'service_role')) return 'authenticated';
  return lower.some((r) => r === 'anon' || r === 'public' || r === 'all') ? 'anon' : 'authenticated';
}

/**
 * Converte linhas vivas (uma por tabela, com `policies` em jsonb) para o
 * MESMO formato de `Map` que `reduceSchema` produz a partir de arquivo —
 * `checkTable`/`runGate` rodam sem mudança nenhuma sobre as duas fontes.
 */
export function buildLiveState(rows) {
  const state = new Map();
  for (const row of rows) {
    const key = String(row.tablename).toLowerCase();
    const policies = new Map();
    for (const p of row.policies ?? []) {
      if (!p?.name) continue;
      policies.set(String(p.name).toLowerCase(), {
        name: p.name,
        role: classifyLiveRoles(p.roles),
        ops: String(p.cmd ?? 'ALL').toUpperCase(),
        file: 'banco vivo',
      });
    }
    state.set(key, { rlsOn: !!row.rls_on, policies });
  }
  return state;
}

/**
 * Busca RLS + policies ao vivo para as tabelas sensíveis. `tableNames` vem de
 * .security/sensitive-tables-rls.json (config local confiável), mas o nome
 * ainda é validado contra `^[a-z0-9_]+$` antes de entrar na query — defesa em
 * profundidade, não porque o arquivo seja entrada do usuário.
 */
export async function fetchLiveState(tableNames) {
  const safeNames = tableNames.filter((t) => /^[a-z0-9_]+$/.test(t));
  if (safeNames.length === 0) return { kind: 'missing-config' };
  const list = safeNames.map((t) => `'${t}'`).join(',');
  const sql = `
    SELECT t.tablename,
           c.relrowsecurity AS rls_on,
           COALESCE(
             json_agg(json_build_object('name', p.policyname, 'roles', p.roles, 'cmd', p.cmd))
               FILTER (WHERE p.policyname IS NOT NULL),
             '[]'
           ) AS policies
    FROM pg_tables t
    JOIN pg_class c ON c.relname = t.tablename AND c.relnamespace = 'public'::regnamespace
    LEFT JOIN pg_policies p ON p.schemaname = 'public' AND p.tablename = t.tablename
    WHERE t.schemaname = 'public' AND t.tablename IN (${list})
    GROUP BY t.tablename, c.relrowsecurity;
  `.trim();
  const result = await querySupabaseReadOnly(sql);
  if (result.kind !== 'live') return result;
  return { kind: 'live', state: buildLiveState(result.rows) };
}

/**
 * Mesma lógica de `runGate`, mas recebe o `state` já construído — por
 * arquivo (`reduceSchema`) ou ao vivo (`buildLiveState`). `runGate`
 * (assinatura antiga, usada pelos testes existentes) delega para esta.
 */
export function runGateFromState({ state, config, source = 'arquivo' }) {
  const tables = config.sensitiveTables ?? [];
  if (tables.length === 0) return { ok: false, results: [], violations: ['sensitiveTables vazio'], source };
  const results = tables.map((t) => checkTable(state, t));
  const violations = results.flatMap((r) => r.violations);
  return { ok: violations.length === 0, results, violations, source };
}

export function runGate({ files, config }) {
  return runGateFromState({ state: reduceSchema(files), config, source: 'arquivo' });
}

async function main() {
  const json = process.argv.includes('--json');
  let config;
  try {
    config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  } catch (error) {
    console.error(`[FAIL] .security/sensitive-tables-rls.json ilegivel: ${error.message}`);
    process.exit(2);
  }
  const tables = config.sensitiveTables ?? [];
  if (tables.length === 0) {
    console.error('[FAIL] sensitiveTables vazio — o gate nao protegeria nada.');
    process.exit(2);
  }

  let snapshot;
  if (hasLiveSupabaseConfig(process.env)) {
    const live = await fetchLiveState(tables.map((t) => t.table));
    if (live.kind === 'live') {
      snapshot = runGateFromState({ state: live.state, config, source: 'banco vivo' });
    } else {
      console.error(`[AVISO] consulta ao banco vivo falhou (${live.kind}) — usando reconstrucao por arquivo.`);
    }
  }

  if (!snapshot) {
    try {
      snapshot = runGate({ files: loadMigrations(), config });
    } catch (error) {
      console.error(`[FAIL] leitura de supabase/migrations falhou: ${error.message}`);
      process.exit(2);
    }
  }

  if (json) {
    console.log(JSON.stringify(snapshot, null, 2));
  } else {
    console.log(`[fonte: ${snapshot.source}]`);
    for (const r of snapshot.results) {
      console.log(
        `[${r.violations.length === 0 ? 'OK  ' : 'FAIL'}] public.${r.table} — rls=${r.rlsOn} policies=${r.policyCount}` +
          (r.anonReachable.length ? ` anon_alcancavel=${r.anonReachable.join(',')}` : ''),
      );
    }
    if (!snapshot.ok) {
      console.error(`\n[FAIL] ${snapshot.violations.length} violacao(oes) de RLS em tabelas sensiveis:`);
      for (const v of snapshot.violations) console.error(`  - ${v}`);
      console.error('');
      process.exit(1);
    }
    console.log(`\n[OK] ${snapshot.results.length} tabela(s) sensivel(is) com RLS habilitado e sem SELECT alcancavel por anon.`);
  }
  process.exit(snapshot.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}