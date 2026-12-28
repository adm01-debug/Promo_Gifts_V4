#!/usr/bin/env node
/**
 * check-internal-functions-closed.mjs
 *
 * Funções internas (lista `public.esteira_rpcs_protegidas`) só podem ser executadas pelo
 * servidor. Reprova quando:
 *   1. uma migration nova concede EXECUTE delas ao navegador, concede em massa, devolve o
 *      padrão "função nova nasce liberada", desmonta a trava ou deixa ler o valor das
 *      credenciais (estático, sempre);
 *   2. no banco, qualquer uma dessas coisas já aconteceu, a lista encolheu, uma delas foi
 *      recriada com outra assinatura ou um dos gatilhos que as fecham está desligado (ao
 *      vivo, com SUPABASE_ACCESS_TOKEN).
 *
 * Roda dentro do Gate 1.13.1 (check-rls-no-policy-drift.mjs) e também sozinho.
 * Exit codes: 0 (passou), 1 (reabertura), 2 (não deu para conferir).
 */

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHECK_RESULT_STATUS, concludeCheck, maskUrl, shouldRequireLive } from './check-result-contract.mjs';
import { querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase/migrations');

/** Versão que fechou a lista e mudou o padrão; as regras estáticas valem para as posteriores. */
export const SINCE = '20270102145000';
const LIST_TABLE = 'esteira_rpcs_protegidas';
const BROWSER_ROLES = /\b(public|anon|authenticated)\b/i;

const stripComments = (sql) => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');

/** Assinaturas que alguma migration colocou na lista protegida, com a versão que as colocou. */
export function protectedSignatures(files) {
  const entries = [];
  for (const { file, sql } of files) {
    for (const statement of stripComments(sql).split(';')) {
      if (!new RegExp(`insert\\s+into\\s+public\\.${LIST_TABLE}`, 'i').test(statement)) continue;
      for (const [, signature] of statement.matchAll(/'(public\.[a-z0-9_]+\([^']*\))'/gi)) {
        entries.push({ version: file.slice(0, 14), signature });
      }
    }
  }
  return entries;
}

export function protectedNames(files) {
  return new Set(protectedSignatures(files).map(({ signature }) => signature.slice(7, signature.indexOf('(')).toLowerCase()));
}

export function findStaticReopenings(files, names) {
  const problems = [];
  for (const { file, sql } of files) {
    if (file.slice(0, 14) <= SINCE) continue;
    for (const raw of stripComments(sql).split(';')) {
      const statement = raw.replace(/\s+/g, ' ').trim();
      const grant = /\bgrant (?:all(?: privileges)?|execute) on (all functions in schema |all routines in schema |functions?\b|routines?\b)(.*?) to (.+)$/i.exec(statement);
      if (grant && BROWSER_ROLES.test(grant[3])) {
        if (/default privileges/i.test(statement)) {
          problems.push(`${file}: devolve o padrão "função nova nasce liberada"`);
        } else if (/^all /i.test(grant[1])) {
          if (/\bpublic\b/i.test(grant[2])) problems.push(`${file}: concede todas as funções de uma vez`);
        } else {
          for (const [, name] of grant[2].matchAll(/(?:public\.)?"?([a-z0-9_]+)"?\s*(?=\(|,|$)/gi)) {
            if (names.has(name.toLowerCase())) problems.push(`${file}: abre ${name} para o navegador`);
          }
        }
      }
      const read = /\bgrant (?:all(?: privileges)?|select)(?: \((.*?)\))? on (?:table )?(.*?) to (.+)$/i.exec(statement);
      if (read && BROWSER_ROLES.test(read[3]) && /\bintegration_credentials\b/i.test(read[2]) && (!read[1] || /\bsecret_value\b/i.test(read[1]))) {
        problems.push(`${file}: deixa o navegador ler o valor das credenciais`);
      }
      if (new RegExp(`\\b(delete from|truncate(?: table)?|drop table(?: if exists)?|update) (?:public\\.)?${LIST_TABLE}\\b`, 'i').test(statement)
        || /\b(drop|alter) event trigger (?:if exists )?(?:evt_relock_esteira_rpcs_internas|evt_auto_revoke_secdef_public_execute)\b/i.test(statement)) {
        problems.push(`${file}: desmonta a trava das funções internas`);
      }
    }
  }
  return [...new Set(problems)];
}

const literal = (text) => `'${text.replaceAll("'", "''")}'`;

/** Uma linha por problema. O que uma migration declara só é cobrado depois de aplicada. */
export function liveSql(signatures) {
  const expected = signatures.map(({ version, signature }) => `(${literal(version)}, ${literal(signature)})`).join(',\n    ');
  return `
  WITH aplicadas AS (SELECT version FROM supabase_migrations.schema_migrations),
  lista AS (SELECT assinatura, split_part(assinatura, '(', 1) AS nome FROM public.${LIST_TABLE}),
  internas AS (
    SELECT p.oid, p.oid::regprocedure::text AS funcao FROM pg_catalog.pg_proc AS p
    WHERE p.pronamespace = 'public'::regnamespace AND 'public.' || p.proname IN (SELECT nome FROM lista)
  )
  SELECT 'função aberta: ' || i.funcao AS problema FROM internas AS i
  WHERE has_function_privilege('anon', i.oid, 'EXECUTE') OR has_function_privilege('authenticated', i.oid, 'EXECUTE')
  UNION ALL
  SELECT 'assinatura nova fora da lista protegida: ' || i.funcao FROM internas AS i
  WHERE NOT EXISTS (SELECT 1 FROM lista AS l WHERE to_regprocedure(l.assinatura) = i.oid)
  UNION ALL
  SELECT 'saiu da lista protegida: ' || e.assinatura FROM (VALUES
    ${expected}
  ) AS e(versao, assinatura)
  WHERE e.versao IN (SELECT version FROM aplicadas) AND e.assinatura NOT IN (SELECT assinatura FROM lista)
  UNION ALL
  SELECT 'valor de credencial legível pelo navegador'
  WHERE (has_column_privilege('authenticated', 'public.integration_credentials', 'secret_value', 'SELECT')
      OR has_column_privilege('anon', 'public.integration_credentials', 'secret_value', 'SELECT'))
    AND '${SINCE}' IN (SELECT version FROM aplicadas)
  UNION ALL
  SELECT 'gatilho desligado: ' || g.nome FROM (VALUES ('evt_relock_esteira_rpcs_internas'), ('evt_auto_revoke_secdef_public_execute')) AS g(nome)
  WHERE NOT EXISTS (SELECT 1 FROM pg_catalog.pg_event_trigger WHERE evtname = g.nome AND evtenabled IN ('O', 'A'))
  UNION ALL
  SELECT DISTINCT 'função nova voltou a nascer liberada para ' || g.rolname
  FROM pg_catalog.pg_default_acl AS d
  CROSS JOIN LATERAL aclexplode(d.defaclacl) AS a
  JOIN pg_catalog.pg_roles AS g ON g.oid = a.grantee
  WHERE d.defaclnamespace = 'public'::regnamespace AND d.defaclobjtype = 'f'
    AND d.defaclrole = 'postgres'::regrole AND g.rolname IN ('anon', 'authenticated')
    AND '${SINCE}' IN (SELECT version FROM aplicadas)
  ORDER BY 1
`.trim();
}

function loadMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => /^\d{14}_.*\.sql$/.test(file))
    .sort()
    .map((file) => ({ file, sql: readFileSync(join(MIGRATIONS_DIR, file), 'utf8') }))
    .filter(({ file, sql }) => file.slice(0, 14) > SINCE || sql.includes(LIST_TABLE));
}

/** { status: 'passed' | 'static-pass' | 'inconclusive', problems, ... } — quem chama decide a saída. */
export async function checkInternalFunctionsClosed({ query = querySupabaseReadOnly, files = loadMigrations() } = {}) {
  const signatures = protectedSignatures(files);
  const names = protectedNames(files);
  const problems = findStaticReopenings(files, names);
  if (signatures.length === 0) problems.push('nenhuma função protegida encontrada nas migrations');
  const live = await query(liveSql(signatures));
  if (live.kind === 'live') problems.push(...live.rows.map((row) => row.problema));
  return {
    problems,
    protectedCount: signatures.length,
    status: live.kind === 'live' ? CHECK_RESULT_STATUS.PASSED
      : live.kind === 'missing-config' ? CHECK_RESULT_STATUS.STATIC_PASS : CHECK_RESULT_STATUS.INCONCLUSIVE,
    reason: live.kind,
    httpStatus: live.httpStatus,
    target: maskUrl(live.target),
  };
}

export function formatProblems(problems) {
  return `🚨 funções internas: ${problems.length} problema(s)\n${problems.map((p) => `   - ${p}`).join('\n')}\n\n`
    + 'Estas rotinas não têm tela: quem as chama é o servidor. Se uma delas precisa mesmo do\n'
    + 'navegador, crie outra função que confira a permissão de quem chama e conceda essa.\n';
}

async function main() {
  const result = await checkInternalFunctionsClosed();
  if (result.problems.length) {
    process.stderr.write(formatProblems(result.problems));
    process.exit(1);
  }
  const semBanco = result.status === CHECK_RESULT_STATUS.STATIC_PASS;
  concludeCheck({
    check: 'internal-functions-closed',
    status: semBanco && shouldRequireLive(process.argv.slice(2)) ? CHECK_RESULT_STATUS.INCONCLUSIVE : result.status,
    summary: `${result.protectedCount} função(ões) interna(s) protegida(s); banco: ${result.reason}`,
    details: { reason: result.reason, httpStatus: result.httpStatus, maskedUrl: result.target },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`[internal-functions-closed] erro inesperado: ${error.message}\n`);
    process.exit(2);
  });
}
