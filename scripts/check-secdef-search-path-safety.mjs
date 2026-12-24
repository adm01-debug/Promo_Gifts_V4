#!/usr/bin/env node
/**
 * check-secdef-search-path-safety.mjs
 *
 * Trava a invariante que mantém seguras as 554 funções SECURITY DEFINER deste
 * banco cujo `search_path` começa por `public` em vez de `pg_catalog`.
 *
 * POR QUE ESTE GUARDA EXISTE, e por que NÃO é uma migration de 554 arquivos:
 *
 * O perigo clássico de SECURITY DEFINER é o `search_path` conter um schema em
 * que o CHAMADOR possa criar objeto: ele cria uma função que sombreia uma do
 * catálogo e passa a executar código próprio com os privilégios do owner.
 *
 * Medido em produção (doufsxqlfjyuvxuezpln) em 2026-12-02:
 *   - 601 funções SECURITY DEFINER em `public`, 0 sem `search_path`;
 *   - 554 delas NÃO começam o `search_path` por `pg_catalog`
 *     (442 usam `search_path=public`, 35 `public, extensions`,
 *      13 `public, pg_catalog`, 10 `public, net`, 9 `public, vault`…);
 *   - 584 têm `public` em algum ponto do `search_path`, que é o número que
 *     este guarda reporta como raio de alcance do schema `public`;
 *   - os schemas citados em algum `search_path` são 8: public (584),
 *     extensions (53), net (23), vault (21), analytics (3),
 *     classification_audit (3), auth (1) e internal (1);
 *   - E o que torna isso inofensivo HOJE:
 *       has_schema_privilege('anon','public','CREATE')          = false
 *       has_schema_privilege('authenticated','public','CREATE') = false
 *       has_schema_privilege('service_role','public','CREATE')  = false
 *
 * Ou seja: nenhum papel que o cliente controla consegue criar objeto em
 * `public`, então não há como sombrear nada. Reescrever 554 funções seria 554
 * oportunidades de regressão em troca de risco zero removido.
 *
 * O que FALTA, e é o que este arquivo entrega: nada impedia a invariante de
 * cair. Um `GRANT CREATE ON SCHEMA public TO authenticated` — uma linha, numa
 * migration de qualquer autor — tornaria 554 funções sequestráveis de uma vez,
 * em silêncio. Este guarda falha nesse dia.
 *
 * O que ele confere, para CADA schema que aparece no `search_path` de alguma
 * função SECURITY DEFINER de `public`:
 *   - `anon`, `authenticated` e o pseudo-papel PUBLIC não têm CREATE nele.
 *
 * `service_role` entra no relatório mas NÃO derruba o gate: ele é a chave de
 * servidor, não um papel que o cliente assume, e já tem acesso amplo por
 * definição. Derrubar por causa dele seria alarme que o operador aprende a
 * ignorar.
 *
 * Fontes de dados, mesma ordem e mesmo helper de check-secdef-anon-drift.mjs:
 *   1. `--from-file=<path.json>` — para teste, sem banco;
 *   2. credencial read-only (Management API ou pg-meta) via
 *      querySupabaseReadOnly;
 *   3. sem credencial → `static-pass`, ou `inconclusive` com `--require-live`.
 */
import { readFileSync } from 'fs';
import {
  CHECK_RESULT_STATUS,
  concludeCheck,
  maskUrl,
  shouldRequireLive,
} from './check-result-contract.mjs';
import { querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const CHECK = 'secdef-search-path-safety';

const argv = process.argv.slice(2);
const fromFileArg = argv.find((a) => a.startsWith('--from-file='));
const REQUIRE_LIVE = shouldRequireLive(argv);

/** Papéis que o cliente controla: CREATE para eles é o que abre o sequestro. */
export const PAPEIS_BLOQUEANTES = ['anon', 'authenticated', 'PUBLIC'];
/** Reportado, nunca bloqueante — ver cabeçalho. */
export const PAPEIS_INFORMATIVOS = ['service_role'];

/**
 * Extrai os schemas do `search_path` de uma função. `proconfig` chega como
 * `search_path=public, extensions` (ou `search_path=""`, que é o mais fechado
 * possível e não cita schema nenhum).
 */
export function schemasDoSearchPath(cfg) {
  if (typeof cfg !== 'string') return [];
  const m = /^search_path=(.*)$/s.exec(cfg.trim());
  if (!m) return [];
  return m[1]
    .split(',')
    .map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
    .filter((s) => s !== '' && s !== '$user')
    // pg_temp é por sessão e não é criável por outro papel; pg_catalog é o
    // catálogo do sistema, onde nem superuser deveria criar.
    .filter((s) => s !== 'pg_temp' && s !== 'pg_catalog');
}

/**
 * Função pura central: dadas as linhas de privilégio por (schema, papel),
 * decide o que bloqueia. Sem I/O, testável.
 *
 * `rows`: [{ schema, role, can_create, secdef_count }]
 */
export function avaliar(rows) {
  const bloqueios = [];
  const avisos = [];
  for (const r of rows ?? []) {
    if (!r || r.can_create !== true) continue;
    const alvo = {
      schema: r.schema,
      role: r.role,
      funcoes_secdef_afetadas: Number(r.secdef_count ?? 0),
    };
    if (PAPEIS_BLOQUEANTES.includes(r.role)) bloqueios.push(alvo);
    else if (PAPEIS_INFORMATIVOS.includes(r.role)) avisos.push(alvo);
  }
  const ordenar = (a, b) =>
    b.funcoes_secdef_afetadas - a.funcoes_secdef_afetadas ||
    a.schema.localeCompare(b.schema) ||
    a.role.localeCompare(b.role);
  return { ok: bloqueios.length === 0, bloqueios: bloqueios.sort(ordenar), avisos: avisos.sort(ordenar) };
}

const SQL = `
  WITH secdef AS (
    SELECT p.oid, coalesce(array_to_string(p.proconfig, ','), '') AS cfg
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef = true
  ),
  -- Um schema por linha, a partir do search_path de cada função.
  schemas AS (
    SELECT DISTINCT
           btrim(replace(s, '"', '')) AS schema_name,
           count(*) OVER (PARTITION BY btrim(replace(s, '"', ''))) AS secdef_count
      FROM secdef,
           regexp_split_to_table(regexp_replace(cfg, '^search_path=', ''), ',') AS s
     WHERE cfg LIKE 'search_path=%'
       AND btrim(replace(s, '"', '')) NOT IN ('', '$user', 'pg_temp', 'pg_catalog')
  ),
  papeis(role_name) AS (
    VALUES ('anon'), ('authenticated'), ('service_role'), ('PUBLIC')
  )
  SELECT sc.schema_name AS schema,
         pa.role_name   AS role,
         has_schema_privilege(
           CASE WHEN pa.role_name = 'PUBLIC' THEN 'public' ELSE pa.role_name END,
           sc.schema_name, 'CREATE'
         ) AS can_create,
         sc.secdef_count
    FROM schemas sc CROSS JOIN papeis pa
   WHERE to_regnamespace(sc.schema_name) IS NOT NULL
   ORDER BY 1, 2;
`.trim();

async function main() {
  let rows;
  let fonte = 'from-file';
  let urlMascarada = null;

  if (fromFileArg) {
    const p = fromFileArg.slice('--from-file='.length);
    const raw = JSON.parse(readFileSync(p, 'utf8'));
    rows = Array.isArray(raw) ? raw : raw.rows || [];
  } else {
    const live = await querySupabaseReadOnly(SQL);
    urlMascarada = maskUrl(live.target);
    if (live.kind !== 'live') {
      return concludeCheck({
        check: CHECK,
        status:
          live.kind === 'missing-config'
            ? REQUIRE_LIVE
              ? CHECK_RESULT_STATUS.INCONCLUSIVE
              : CHECK_RESULT_STATUS.STATIC_PASS
            : CHECK_RESULT_STATUS.INCONCLUSIVE,
        summary:
          live.kind === 'missing-config'
            ? 'sem credencial read-only; a invariante de CREATE em schema não pôde ser conferida ao vivo'
            : `banco indisponível para consulta read-only (${live.kind})`,
        details: { reason: live.kind, requireLive: REQUIRE_LIVE, maskedUrl: urlMascarada },
      });
    }
    rows = live.rows;
    fonte = live.source;
  }

  const r = avaliar(rows);
  const schemasVistos = [...new Set((rows ?? []).map((x) => x?.schema).filter(Boolean))];

  if (!r.ok) {
    return concludeCheck({
      check: CHECK,
      status: CHECK_RESULT_STATUS.FAILED,
      summary:
        `${r.bloqueios.length} par(es) schema×papel com CREATE que tornam função SECURITY DEFINER sequestrável: ` +
        r.bloqueios
          .map((b) => `${b.role} pode CREATE em "${b.schema}" (${b.funcoes_secdef_afetadas} função(ões) SECDEF)`)
          .join('; ') +
        '. Revogue o CREATE (ALTER DEFAULT PRIVILEGES / REVOKE CREATE ON SCHEMA) ou tire o schema do search_path dessas funções.',
      details: { bloqueios: r.bloqueios, avisos: r.avisos, schemas: schemasVistos, source: fonte, maskedUrl: urlMascarada },
    });
  }

  return concludeCheck({
    check: CHECK,
    status: CHECK_RESULT_STATUS.PASSED,
    summary:
      `nenhum papel de cliente (anon/authenticated/PUBLIC) tem CREATE nos ${schemasVistos.length} schema(s) ` +
      'que aparecem no search_path de funções SECURITY DEFINER' +
      (r.avisos.length ? ` · service_role tem CREATE em ${r.avisos.length} (informativo, não bloqueia)` : ''),
    details: { avisos: r.avisos, schemas: schemasVistos, source: fonte, maskedUrl: urlMascarada },
  });
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  main().catch((err) => {
    process.stderr.write(`[${CHECK}] erro inesperado: ${err.message}\n`);
    process.exit(2);
  });
}
