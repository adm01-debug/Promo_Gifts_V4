/**
 * `contract-check` — verificação de contrato das bridges internas (role dev).
 *
 * Bate em `external-db-bridge` (operação `select`) e em `webhook-inbound`
 * (contrato de assinatura HMAC) e devolve status, `ok` e latência de cada um.
 *
 * Origem: era `test-contract-orchestrator`. A #5260 renomeou-a para
 * `contract-check` e atualizou tudo em volta — catálogo de authz
 * (`tests/edge-functions/live/_authz.ts:161`), contratos de webhook
 * (`tests/contracts/webhook-schemas.ts:1345`), suíte LIVE
 * (`tests/edge-functions/live/contract-check.test.ts`) e o catálogo de testes
 * (`tests/unit/edge-live-suite-catalogs.test.ts:24`) — mas a pasta nova nunca
 * foi criada: o commit `7411f742f4` apagou a antiga e não acrescentou esta.
 * Este arquivo é a função que faltava, recuperada de
 * `7411f742f4^:supabase/functions/test-contract-orchestrator/index.ts`.
 *
 * `SIMULATION_BYPASS_KEY` vem de `integration_credentials`/env via
 * `resolveCredential()`, nunca hardcoded (E-bypass). Sem a chave a função
 * devolve 503 explícito — fail-closed, não segue sem bypass.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { encodeHex } from "https://deno.land/std@0.224.0/encoding/hex.ts";
import { buildPublicCorsHeaders } from "../_shared/cors.ts";
import { resolveCredential } from "../_shared/credentials.ts";
import { authorize } from "../_shared/authorize.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";

import { createStructuredLogger } from "../_shared/structured-logger.ts";
const corsHeaders = buildPublicCorsHeaders({ allowMethods: "POST, OPTIONS" });

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return encodeHex(new Uint8Array(sig));
}

Deno.serve(async (req) => {
<<<<<<< HEAD
  const log = createStructuredLogger({ fn: "contract-check", requestId: getOrCreateRequestId(req), req });
  if (req.method === "OPTIONS") return log.respond(new Response(null, { headers: corsHeaders }));
=======
  const log = createStructuredLogger({ fn: "contract-check", requestId: crypto.randomUUID(), req });
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
>>>>>>> origin/main

  // E026: exigir role dev — sem auth = 401
  const authResult = await authorize(req, { requireRole: 'dev' });
  if (!authResult.ok) return authResult.response;

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const results = [];

  // SIMULATION_BYPASS_KEY: resolvido via vault/env, nunca hardcoded.
  // Se não estiver configurado, esta verificação não consegue executar
  // os contratos que exigem bypass — devolve 503 explícito (fail-closed).
  const bypassRes = await resolveCredential("SIMULATION_BYPASS_KEY", supabase);
  const SIM_BYPASS = bypassRes.value;
  if (!SIM_BYPASS) {
    return new Response(
      JSON.stringify({
        error: "service_misconfigured",
        message: "SIMULATION_BYPASS_KEY não configurado em integration_credentials nem em env. Esta verificação exige bypass para chamar bridges internas.",
      }),
      { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  try {
    // 1. Testar external-db-bridge (Operação de Select Mocado ou Simples)
    const bridgeStart = performance.now();
    try {
      const bridgeRes = await fetch(`${supabaseUrl}/functions/v1/external-db-bridge`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${SIM_BYPASS}`, "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "select", table: "products", limit: 1 })
      });
      results.push({
        name: "external-db-bridge",
        status: bridgeRes.status,
        ok: bridgeRes.ok,
        latency: performance.now() - bridgeStart
      });
    } catch (e) {
      results.push({ name: "external-db-bridge", error: String(e) });
    }

    // 2. Testar webhook-inbound (Contrato de Assinatura)
    const inboundStart = performance.now();
    try {
      const payload = { event: "test", data: { ping: "pong" } };
      // Usar o mesmo segredo já resolvido para assinar (consistente com o endpoint mockado).
      const signature = "sha256=" + await hmacSign(JSON.stringify(payload), SIM_BYPASS);

      // E026: endpoint de teste deve existir via migration, não provisionado em runtime
      const inboundRes = await fetch(`${supabaseUrl}/functions/v1/webhook-inbound?slug=test-automated`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-signature-256": signature
        },
        body: JSON.stringify(payload)
      });
      results.push({
        name: "webhook-inbound",
        status: inboundRes.status,
        ok: inboundRes.ok,
        latency: performance.now() - inboundStart
      });
    } catch (e) {
      results.push({ name: "webhook-inbound", error: String(e) });
    }

<<<<<<< HEAD
    return log.respond(new Response(JSON.stringify({ results }, null, 2), {
=======
    log.info("contract-check_ok", { total: results.length });
    return new Response(JSON.stringify({ results }, null, 2), {
>>>>>>> origin/main
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }));
  } catch (err) {
    // CodeQL js/stack-trace-exposure: o detalhe do erro fica no log da function,
    // nao na resposta. Quem chama so precisa saber que a verificacao nao rodou.
<<<<<<< HEAD
    log.error("contract_check_failed", { error: err instanceof Error ? err.message : String(err) });
    return log.respond(new Response(JSON.stringify({ error: "contract-check falhou" }), {
=======
    log.error("contract-check_falhou", { err });
    return new Response(JSON.stringify({ error: "contract-check falhou" }), {
>>>>>>> origin/main
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    }));
  }
});
