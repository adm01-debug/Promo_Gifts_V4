#!/usr/bin/env node
/**
 * Bloqueia a promocao do consumidor transacional de orcamentos enquanto o
 * projeto canonico ainda expuser o contrato destrutivo anterior.
 *
 * O check e somente leitura: consulta pg_catalog pela Management API ou le um
 * fixture explicito. Em modo --require-live, ausencia de credencial/evidencia
 * termina como inconclusiva (exit 2), nunca como aprovacao silenciosa.
 */
import { readFileSync } from 'node:fs';
import { CHECK_RESULT_STATUS, concludeCheck, shouldRequireLive } from './check-result-contract.mjs';
import { querySupabaseReadOnly } from './supabase-read-only-query.mjs';

const CHECK = 'Quote RPC canonical readiness';
const CANONICAL_PROJECT_REF = 'doufsxqlfjyuvxuezpln';
const REQUIRE_LIVE = shouldRequireLive();
const FROM_FILE = process.argv.find((arg) => arg.startsWith('--from-file='));

const SQL = `
SELECT
  p.oid::regprocedure::text AS signature,
  md5(p.prosrc) AS body_md5,
  NOT p.prosecdef AS security_invoker,
  pg_get_userbyid(p.proowner) AS owner,
  coalesce(array_to_string(p.proconfig, ','), '') AS proconfig,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute,
  position('product_variant_id' IN p.prosrc) > 0 AS has_product_variant_id,
  position('product_description' IN p.prosrc) > 0 AS has_product_description,
  position('artwork_urls' IN p.prosrc) > 0 AS has_artwork_urls,
  position('mockup_urls' IN p.prosrc) > 0 AS has_mockup_urls,
  position('selected_packaging_id' IN p.prosrc) > 0 AS has_selected_packaging_id,
  position('_removed_item_ids' IN p.prosrc) > 0 AS has_removed_item_ids,
  position('Version must advance exactly once' IN p.prosrc) > 0 AS has_exact_version_guard,
  position('explicit_client_version_bump_v1' IN p.prosrc) > 0 AS has_explicit_bump,
  position('FOR UPDATE' IN p.prosrc) > 0 AS has_row_lock
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.oid IN (
    to_regprocedure('public.create_quote_transactional(jsonb,jsonb)'),
    to_regprocedure('public.increment_quote_version()'),
    to_regprocedure('public.update_quote_transactional(uuid,jsonb,jsonb,integer)')
  )
ORDER BY signature;
`.trim();

const CONTRACTS = {
  'create_quote_transactional(jsonb,jsonb)': {
    // 2026-11-21: corpo passou a incluir as 3 colunas de frete
    // (freight_plan, freight_mix_mode, show_freight_plan_to_client)
    // mantendo todo o contrato transacional (baseline 20261015140000).
    // 2026-12-04: a migration 20261130013904 (P0 #61) passou a chamar
    // fn_quote_assert_server_price antes de gravar itens.
    // 2026-12-07: hash realinhado ao corpo que esta em producao. Medido ao
    // vivo em pg_proc: md5(prosrc)=3021a1f9e3fe578e56829797451e6222, com
    // fn_quote_assert_server_price(jsonb) presente e chamada pelo corpo. O
    // hash anterior era do corpo de antes do apply de 2026-12-04, e reprovava
    // o gate em toda PR.
    // 2026-12-13: hash e proconfig realinhados ao que esta em producao.
    // A 20261223090000 (aplicada em 12/12) acrescentou estimated_delivery_days
    // ao INSERT: md5(prosrc)=7966a449ffbd96bf4bc2b4893334be1a. O search_path
    // foi achatado para `public` pela 20260529192405, aplicada em 12/12; a
    // 20261223130000 devolve `public, extensions`.
    bodyMd5: '7966a449ffbd96bf4bc2b4893334be1a',
    proconfig: 'search_path=public, extensions',
    markers: [
      'has_product_variant_id',
      'has_product_description',
      'has_artwork_urls',
      'has_mockup_urls',
      'has_selected_packaging_id',
    ],
  },
  'increment_quote_version()': {
    // 2026-12-13: search_path realinhado a producao. A 20260527193640,
    // aplicada em 12/12, achatou para `public`; a 20261223130000 devolve o
    // valor de 11/12 (`pg_catalog, public`). md5 inalterado.
    bodyMd5: 'f1ebe660a6db383225a8d885642759b1',
    proconfig: 'search_path=pg_catalog, public',
    markers: ['has_explicit_bump'],
  },
  'update_quote_transactional(uuid,jsonb,jsonb,integer)': {
    // 2026-11-21: corpo passou a incluir as 3 colunas de frete
    // (freight_plan, freight_mix_mode, show_freight_plan_to_client)
    // mantendo todo o contrato transacional (baseline 20261015140000).
    // 2026-12-04: a migration 20261202134500 passou a chamar
    // fn_quote_assert_server_price (fecha o P0 #61) e trocou o coalesce de
    // client_cnpj por CASE WHEN _quote_patch ? 'client_cnpj'. Aplicada em
    // producao em 2026-12-04.
    // 2026-12-07: hash realinhado ao corpo que esta em producao. Medido ao
    // vivo em pg_proc: md5(prosrc)=25b59340d63bf228ba230871ba61a83b, com a chamada de
    // fn_quote_assert_server_price e o CASE WHEN _quote_patch ? 'client_cnpj'
    // presentes. O hash anterior era do corpo de antes do apply.
    // 2026-12-13: hash realinhado ao corpo em producao depois da
    // 20261223090000 (estimated_delivery_days no SET):
    // md5(prosrc)=7bb2459ad9a9d42d1d85b90d44dcb287. search_path volta a
    // `public, extensions` com a 20261223130000.
    bodyMd5: '7bb2459ad9a9d42d1d85b90d44dcb287',
    proconfig: 'search_path=public, extensions',
    markers: [
      'has_product_variant_id',
      'has_product_description',
      'has_artwork_urls',
      'has_mockup_urls',
      'has_selected_packaging_id',
      'has_removed_item_ids',
      'has_exact_version_guard',
      'has_row_lock',
    ],
  },
};

function conclude(status, reason, summary, details = {}) {
  concludeCheck({
    check: CHECK,
    status,
    summary,
    details: { reason, requireLive: REQUIRE_LIVE, ...details },
  });
}

function validate(rows) {
  const bySignature = new Map(rows.map((row) => [row.signature, row]));
  const issues = [];

  for (const [signature, contract] of Object.entries(CONTRACTS)) {
    const row = bySignature.get(signature);
    if (!row) {
      issues.push(`${signature}: ausente`);
      continue;
    }
    if (row.body_md5 !== contract.bodyMd5) issues.push(`${signature}: corpo SQL divergente`);
    if (row.security_invoker !== true) issues.push(`${signature}: nao e SECURITY INVOKER`);
    if (row.owner !== 'postgres') issues.push(`${signature}: owner inesperado`);
    if (row.proconfig !== contract.proconfig) issues.push(`${signature}: search_path divergente`);
    if (row.authenticated_execute !== true) issues.push(`${signature}: authenticated sem EXECUTE`);
    if (row.service_role_execute !== true) issues.push(`${signature}: service_role sem EXECUTE`);
    for (const marker of contract.markers) {
      if (row[marker] !== true) issues.push(`${signature}: marcador ${marker} ausente`);
    }
  }

  for (const row of rows) {
    if (!Object.hasOwn(CONTRACTS, row.signature)) {
      issues.push(`${row.signature}: overload inesperado no resultado`);
    }
  }
  return issues;
}

async function loadRows() {
  if (FROM_FILE) {
    const path = FROM_FILE.slice('--from-file='.length);
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    const rows = Array.isArray(parsed) ? parsed : parsed.rows;
    if (!Array.isArray(rows)) throw new Error('fixture precisa conter um array rows');
    return { kind: 'fixture', rows };
  }

  if (process.env.SUPABASE_PROJECT_REF && process.env.SUPABASE_PROJECT_REF !== CANONICAL_PROJECT_REF) {
    return { kind: 'wrong-project' };
  }
  // querySupabaseReadOnly só usa a Management API (que valida o project ref)
  // quando SUPABASE_PROJECT_REF *e* SUPABASE_ACCESS_TOKEN estão ambos
  // presentes. Faltando qualquer um dos dois, ela cai para o fallback
  // pg-meta via VITE_SUPABASE_URL — e o .env local costuma apontar essa
  // variável para o projeto Lovable Cloud (pqp), não o canônico. Então
  // sempre que esse fallback pode ser usado, a URL precisa ser validada
  // aqui, mesmo com SUPABASE_ACCESS_TOKEN definido sozinho.
  if (!process.env.SUPABASE_PROJECT_REF || !process.env.SUPABASE_ACCESS_TOKEN) {
    const url = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
    if (!url.includes(CANONICAL_PROJECT_REF)) {
      return { kind: 'missing-config' };
    }
  }
  return querySupabaseReadOnly(SQL);
}

async function main() {
  let result;
  try {
    result = await loadRows();
  } catch {
    return conclude(
      CHECK_RESULT_STATUS.INCONCLUSIVE,
      'invalid_fixture_or_query',
      'Nao foi possivel produzir evidencia verificavel do contrato canonico.',
    );
  }

  if (result.kind === 'wrong-project') {
    return conclude(
      CHECK_RESULT_STATUS.FAILED,
      'wrong_project',
      'O gate recusou consultar um projeto diferente do Supabase canonico.',
    );
  }
  if (result.kind === 'missing-config') {
    return conclude(
      REQUIRE_LIVE ? CHECK_RESULT_STATUS.INCONCLUSIVE : CHECK_RESULT_STATUS.STATIC_PASS,
      'missing_credentials',
      REQUIRE_LIVE
        ? 'Credenciais read-only ausentes; prontidao canonica nao comprovada.'
        : 'Sem credenciais read-only; verificacao permaneceu explicitamente estatica.',
    );
  }
  if (result.kind !== 'live' && result.kind !== 'fixture') {
    return conclude(
      CHECK_RESULT_STATUS.INCONCLUSIVE,
      result.kind,
      'A consulta read-only do contrato canonico nao produziu evidencia conclusiva.',
      { httpStatus: result.httpStatus ?? null },
    );
  }

  const issues = validate(result.rows);
  const hashes = Object.fromEntries(
    result.rows.map((row) => [row.signature, row.body_md5 ?? null]),
  );
  if (issues.length > 0) {
    return conclude(
      CHECK_RESULT_STATUS.FAILED,
      'canonical_contract_not_applied',
      'O Supabase canonico ainda nao atende ao contrato transacional exigido pelo frontend.',
      { issues, observedBodyMd5: hashes, source: result.kind },
    );
  }

  return conclude(
    CHECK_RESULT_STATUS.PASSED,
    'canonical_contract_verified',
    'As tres funcoes canonicas atendem ao contrato transacional e de concorrencia revisado.',
    { signatures: Object.keys(CONTRACTS), observedBodyMd5: hashes, source: result.kind },
  );
}

main();
