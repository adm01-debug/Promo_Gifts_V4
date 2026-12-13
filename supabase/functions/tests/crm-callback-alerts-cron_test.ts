/**
 * crm-callback-alerts-cron_test.ts
 *
 * Invariantes de origem (offline) do alerta de falha do CRM:
 *
 *  1. `crm-callback-alerts` aceita `x-cron-secret` (= vault `CRON_SECRET`) além do
 *     Bearer service_role. Sem isso o pg_cron não consegue autenticar, porque
 *     `SUPABASE_SERVICE_ROLE_KEY` não existe no vault.
 *  2. A migration `20261224120000_cron_crm_callback_alerts.sql` agenda o job
 *     `crm_callback_alerts` de minuto em minuto, chamando a edge pela base URL
 *     dinâmica e falhando ruidosamente quando um pré-requisito falta.
 *
 * Contexto: a edge existia desde 05/12 e nunca foi agendada — 62 de 111 eventos
 * com `result='error'` passaram sem alerta.
 */
import { assert, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

const RAIZ = new URL("../../../", import.meta.url);
const EDGE = new URL("supabase/functions/crm-callback-alerts/index.ts", RAIZ);
const MIGRATION = new URL(
  "supabase/migrations/20261224120000_cron_crm_callback_alerts.sql",
  RAIZ,
);

async function ler(url: URL): Promise<string> {
  return await Deno.readTextFile(url);
}

Deno.test("edge autentica o cron por x-cron-secret (CRON_SECRET)", async () => {
  const src = await ler(EDGE);
  assertStringIncludes(src, "authorizeCron");
  assertStringIncludes(src, 'secretEnvName: "CRON_SECRET"');
  assertStringIncludes(src, 'headerName: "x-cron-secret"');
});

Deno.test("edge mantém o Bearer service_role e falha fechado sem nenhum dos dois", async () => {
  const src = await ler(EDGE);
  assertStringIncludes(src, "constantTimeEqual(bearer, svc)");
  assertStringIncludes(src, "if (!cronOk && (!bearer || !constantTimeEqual(bearer, svc)))");
});

Deno.test("migration agenda o job crm_callback_alerts de minuto em minuto", async () => {
  const sql = await ler(MIGRATION);
  assertStringIncludes(sql, "cron.schedule(");
  assertStringIncludes(sql, "'crm_callback_alerts'");
  assertStringIncludes(sql, "'* * * * *'");
  assertStringIncludes(sql, "/functions/v1/crm-callback-alerts");
  assertStringIncludes(sql, "public.get_edge_functions_base_url()");
  assertStringIncludes(sql, "public.get_edge_function_secret('CRON_SECRET')");
});

Deno.test("migration é idempotente e falha ruidosamente sem pré-requisito", async () => {
  const sql = await ler(MIGRATION);
  assertStringIncludes(sql, "cron.unschedule('crm_callback_alerts')");
  assertStringIncludes(sql, "ON CONFLICT (key) DO NOTHING");
  assert(sql.includes("RAISE EXCEPTION"), "guarda precisa ser fail-loud");
  assert(!sql.includes("RAISE NOTICE"), "aviso silencioso deixa o alerta órfão de novo");
});

Deno.test("migration não carrega chave literal no corpo do SQL", async () => {
  const sql = await ler(MIGRATION);
  assert(!/eyJ[A-Za-z0-9_-]{10,}/.test(sql), "nenhum JWT literal no arquivo");
});
