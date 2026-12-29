// webhook-dispatcher: dispatches an event to all active outbound_webhooks
// subscribed to that event. HMAC signs payload with webhook secret. Retries
// with backoff and logs each attempt to webhook_deliveries.
//
// AUTORIZAÇÃO (SEC-003 fail-closed, 2026-05-22):
//   - Modo A: header `x-dispatcher-secret: <SECRET>` (triggers DB, RPCs, cron)
//   - Modo B: `Authorization: Bearer <user JWT>` + role >= supervisor (frontend)
//   - test_mode e replay_delivery_id exigem Modo B (operação sensível)
//   - Se WEBHOOK_DISPATCHER_SECRET não estiver configurado em vault/env,
//     authorizeDispatcher devolve 503 service_misconfigured (fail-closed).
//
// Ver: supabase/functions/_shared/dispatcher-auth.ts
import { crypto } from "https://deno.land/std@0.224.0/crypto/mod.ts";
import { encodeHex } from "https://deno.land/std@0.224.0/encoding/hex.ts";
import { parseContract } from "../_shared/contracts/index.ts";
import { WebhookDispatcherSchemas } from "../_shared/contracts/schemas/webhook-dispatcher.ts";
import { buildPublicCorsHeaders } from "../_shared/cors.ts";
import { authorizeDispatcher } from "../_shared/dispatcher-auth.ts";
import { assertSwitchEnabled } from "../_shared/kill_switch.ts";
import { getCredential } from "../_shared/credentials.ts";
import { getBreaker } from "../_shared/circuit-breaker.ts";
// QA Etapa 043/044 (ACH-009): allowlist de destino em outbound_webhook_allowed_hosts.
// Registra would-block sem bloquear. Etapa 044 liga o bloqueio efetivo.
// Métrica por tentativa → webhook_delivery_metrics (painel "Saúde da Aplicação").
import { endpointHost, recordDeliveryMetric } from "../_shared/delivery-metrics.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { compatErrorResponse } from "../_shared/contracts/legacy-compat.ts";
import { safeErrorResponse } from "../_shared/error-response.ts";

const corsHeaders = buildPublicCorsHeaders({ allowMethods: "POST, OPTIONS" });

// Schemas (v1/v2) movidos para _shared/contracts/schemas/webhook-dispatcher.ts

// Circuit breaker: 5 falhas consecutivas → desativa o webhook
const CIRCUIT_BREAKER_THRESHOLD = 5;

// E091 / item 229 do catalogo: fetch de webhook sem timeout pendurava a
// entrega ate o runtime matar a funcao, e o breaker nunca registrava a falha.
// Alinhado ao default de `_shared/external-fetch.ts` (10s).
const WEBHOOK_FETCH_TIMEOUT_MS = 10_000;

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return encodeHex(new Uint8Array(sig));
}

async function payloadHash(payload: string): Promise<string> {
  const data = new TextEncoder().encode(payload);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return encodeHex(new Uint8Array(hash));
}

/**
 * ACH-009 / etapa 044 — destino de saída fora da lista liberada.
 *
 * Não usa `validateExternalUrl`: aquela allowlist é de CDN de imagem do catálogo
 * e barra qualquer cliente real. O que vale para webhook de saída está em
 * `outbound_webhook_allowed_hosts` (hostname, sem curinga), decidido por admin.
 *
 * `mode`:
 *   - `enforce` → recusa a entrega (o admin vê o motivo em webhook_deliveries)
 *   - `observe` → entrega, mas grava `allowlist_would_block` para calibragem
 *   - sem linha → bloqueado (falha fechada)
 * Valor inválido de propósito também bloqueia: a lista é a fonte da verdade.
 */
export async function resolveAllowlistMode(
  supabase: { from: (table: string) => any },
  host: string,
): Promise<{ mode: "allow" | "observe" | "block"; reason?: string }> {
  const { data, error } = await supabase
    .from("outbound_webhook_allowed_hosts")
    .select("mode")
    .eq("host", host.toLowerCase())
    .maybeSingle();
  if (error) {
    // Falha de leitura não pode liberar destino: cai para o comportamento antigo
    // (sem bloqueio) só se a tabela não existir; qualquer outro erro bloqueia.
    const msg = String((error as { message?: string }).message ?? "");
    if (msg.includes("does not exist") || (error as { code?: string }).code === "42P01") {
      return { mode: "allow", reason: "allowlist_unavailable" };
    }
    return { mode: "block", reason: `allowlist_lookup_failed:${msg.slice(0, 120)}` };
  }
  const mode = (data as { mode?: string } | null)?.mode;
  if (mode === "enforce") return { mode: "allow" };
  if (mode === "observe") return { mode: "observe" };
  return { mode: "block", reason: "host_not_allowlisted" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const killResponse = await assertSwitchEnabled('edge_webhook_dispatcher', req, corsHeaders);
  if (killResponse) return killResponse;

  // Guard: require X-Dispatcher-Secret to prevent unauthorized invocations
  // fix: ssot-bypass — credential vault
  const dispatcherSecret = await getCredential("WEBHOOK_DISPATCHER_SECRET");
  if (dispatcherSecret) {
    const incoming = req.headers.get("x-dispatcher-secret");
    if (!incoming || incoming !== dispatcherSecret) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const requestId = getOrCreateRequestId(req);

  try {
    // Validação de contrato (v1 default, v2 via accept-version).
    // parseContract retorna 400 (json inválido/vazio), 422 (validação), 406 (versão).
    const contractResult = await parseContract(req, WebhookDispatcherSchemas, { corsHeaders });
    if (!contractResult.ok) return contractResult.response;
    const { version: contractVersion, data: parsedData } = contractResult;

    // Normalização v1/v2 → forma interna comum.
    // v2 usa discriminated union por `mode`; v1 é o shape histórico.
    let event: string = "";
    let payload: unknown;
    let replay_delivery_id: string | undefined;
    let test_mode: boolean | undefined;
    let test_webhook_id: string | undefined;
    if (contractVersion === "2") {
      const d = parsedData as {
        mode: "dispatch" | "replay" | "test";
        event?: string;
        payload?: Record<string, unknown>;
        replay_delivery_id?: string;
        test_webhook_id?: string;
      };
      if (d.mode === "replay") {
        replay_delivery_id = d.replay_delivery_id;
      } else if (d.mode === "test") {
        event = d.event ?? "";
        payload = d.payload;
        test_mode = true;
        test_webhook_id = d.test_webhook_id;
      } else {
        event = d.event ?? "";
        payload = d.payload;
      }
    } else {
      const d = parsedData as {
        event: string;
        payload?: unknown;
        replay_delivery_id?: string;
        test_mode?: boolean;
        test_webhook_id?: string;
      };
      event = d.event;
      payload = d.payload;
      replay_delivery_id = d.replay_delivery_id;
      test_mode = d.test_mode;
      test_webhook_id = d.test_webhook_id;
    }

    // Operações que mexem com webhook específico (test/replay) só por Modo B
    const requiresUserContext = !!(test_mode || replay_delivery_id);

    const auth = await authorizeDispatcher(req, {
      corsHeaders,
      requireUserContext: requiresUserContext,
      minRole: "supervisor",
    });
    if (!auth.ok) return auth.response;

    const supabase = auth.supabaseAdmin;

    // Test mode (Onda 13 #9): single-shot, no retries, no DB write, no breaker
    if (test_mode) {
      if (!test_webhook_id) {
        const message = "test_webhook_id obrigatório em test_mode";
        return compatErrorResponse(
          "validation_failed", { ...corsHeaders, ...contractResult.responseHeaders }, { error: message },
          [{ path: "test_webhook_id", code: "required", message }], message,
        );
      }
      const { data: hook, error: hookErr } = await supabase
        .from("outbound_webhooks")
        .select("id, name, url, secret_ref")
        .eq("id", test_webhook_id)
        .maybeSingle();
      if (hookErr || !hook) {
        return new Response(JSON.stringify({ error: "Webhook não encontrado" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const hookContractVersion: string = (hook as { contract_version?: string }).contract_version ?? "v1";
      const bodyJson = JSON.stringify({
        event,
        timestamp: new Date().toISOString(),
        test: true,
        version: hookContractVersion,
        data: payload ?? null,
      });
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": "PromoGifts-Webhooks/1.0 (test)",
        "X-Event": event,
        "X-Webhook-Id": hook.id,
        "X-Test-Mode": "1",
        "X-Contract-Version": hookContractVersion,
      };
      const secret = hook.secret_ref ? Deno.env.get(hook.secret_ref) : null;
      // fix_version=2026-07-09-webhook-header-compat: lê signature_header do registro (x-webhook-signature para Champions V2)
      const _sigHdr = ((hook as {signature_header?: string}).signature_header) ?? "X-Signature-256";
      if (secret) headers[_sigHdr] = "sha256=" + await hmacSign(bodyJson, secret);
      // ACH-009 / etapa 044: destino fora da lista liberada é recusado antes do fetch.
      // Test mode não grava em webhook_deliveries, então a resposta é a única pista
      // para o admin de que o host precisa ser liberado.
      const _hostTest = (() => { try { return new URL(hook.url).hostname; } catch { return hook.url; } })();
      const _allowTest = await resolveAllowlistMode(supabase, _hostTest);
      if (_allowTest.mode === "block") {
        console.error(JSON.stringify({
          level: "error", context: "webhook_test_blocked", mode: "enforce",
          verdict: "blocked", host: _hostTest,
          reason: _allowTest.reason, webhook_id: hook.id, event, test_mode: true,
        }));
        return new Response(JSON.stringify({
          ok: false,
          error: "allowlist_blocked",
          host: _hostTest,
          reason: _allowTest.reason,
          message:
            `Destino bloqueado: o host ${_hostTest} não está liberado para webhooks de saída. ` +
            `Um admin precisa liberar ${_hostTest} em Webhooks → Destinos permitidos.`,
        }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (_allowTest.mode === "observe") {
        console.log(JSON.stringify({ level: "warn", context: "allowlist", verdict: "would-block",
          host: _hostTest, webhook_id: hook.id, event, test_mode: true }));
      } else {
        console.log(JSON.stringify({ level: "info", context: "allowlist", verdict: "pass",
          host: _hostTest, webhook_id: hook.id, event, test_mode: true }));
      }
      const start = Date.now();
      try {
        const res = await fetch(hook.url, { method: "POST", headers, body: bodyJson,
          signal: AbortSignal.timeout(WEBHOOK_FETCH_TIMEOUT_MS) });
        const respText = (await res.text()).slice(0, 4000);
        // O admin precisa saber, no log do teste, qual webhook foi exercitado e se passou:
        // test mode não grava em webhook_deliveries, então este é o único registro.
        console.log(JSON.stringify({
          level: res.ok ? "info" : "warn", context: "webhook_test_result",
          webhook_id: hook.id, event, success: res.ok, status_code: res.status, test_mode: true,
        }));
        return new Response(JSON.stringify({
          ok: true,
          test_mode: true,
          webhook_id: hook.id,
          status_code: res.status,
          latency_ms: Date.now() - start,
          response_body: respText,
          success: res.ok,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      } catch (err) {
        console.error(JSON.stringify({
          level: "error", context: "webhook_test_result",
          webhook_id: hook.id, event, success: false,
          error: err instanceof Error ? err.message : "Erro de rede", test_mode: true,
        }));
        return new Response(JSON.stringify({
          ok: true,
          test_mode: true,
          webhook_id: hook.id,
          status_code: null,
          latency_ms: Date.now() - start,
          error: err instanceof Error ? err.message : "Erro de rede",
          success: false,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Replay mode: load the original delivery and re-target only its webhook
    let replayHookId: string | null = null;
    if (replay_delivery_id) {
      const { data: orig, error: origErr } = await supabase
        .from("webhook_deliveries")
        .select("webhook_id, event, payload")
        .eq("id", replay_delivery_id)
        .maybeSingle();
      if (origErr || !orig) {
        return new Response(JSON.stringify({ error: "Delivery não encontrada" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      event = orig.event;
      payload = orig.payload;
      replayHookId = orig.webhook_id;
    }

    let hooksQuery = supabase
      .from("outbound_webhooks")
      .select("*")
      .contains("events", [event]);
    if (replayHookId) {
      hooksQuery = hooksQuery.eq("id", replayHookId); // replay ignora active flag
    } else {
      hooksQuery = hooksQuery.eq("active", true);
    }
    const { data: hooks, error } = await hooksQuery;
    if (error) throw error;

    if (!hooks || hooks.length === 0) {
      return new Response(JSON.stringify({ ok: true, dispatched: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // bodyJson is rebuilt per-hook below so we can stamp the hook's
    // configured `contract_version` into the payload + signature.
    const baseEnvelope = {
      event,
      timestamp: new Date().toISOString(),
      data: payload ?? null,
    };
    const results: Array<Record<string, unknown>> = [];

    for (const hook of hooks) {
      // Per-hook contract version: each outbound endpoint can be pinned to v1
      // (legacy) or v2 (new schema) — column lands in the same migration that
      // ships parseVersionedBody in product-webhook. Defaults to v1.
      const hookContractVersion: string = (hook as { contract_version?: string }).contract_version ?? "v1";
      const bodyJson = JSON.stringify({
        ...baseEnvelope,
        version: hookContractVersion,
      });
      const phash = await payloadHash(bodyJson);
      const policy = hook.retry_policy ?? { max_attempts: 3, backoff_seconds: [5, 30, 120] };
      const max = Math.max(1, Math.min(5, Number(policy.max_attempts ?? 3)));
      const backoff = Array.isArray(policy.backoff_seconds) ? policy.backoff_seconds : [5, 30, 120];
      let success = false;
      let attempt = 0;
      let deliveryRowInserted = false;

      // Atomic delivery claim: claim_webhook_delivery inserts a lock row within
      // its own transaction via INSERT ... ON CONFLICT DO NOTHING. The unique
      // constraint on (webhook_id, payload_hash) ensures only one concurrent
      // invocation acquires the lock — the other receives FALSE and skips.
      // This closes the race that existed with check_webhook_dedup, where the
      // advisory lock was released before the delivery INSERT happened.
      const { data: claimed, error: claimErr } = await supabase.rpc('claim_webhook_delivery', {
        p_webhook_id: hook.id,
        p_payload_hash: phash ?? null,
      });
      if (claimErr) {
        // Fail closed: without a confirmed claim we have no dedup guarantee.
        // Logging and continuing would re-open the race we just closed.
        console.warn('[webhook-dispatcher] claim_webhook_delivery error (skipping delivery):', claimErr);
        results.push({ webhook_id: hook.id, status: 'skipped_claim_error' });
        continue;
      } else if (!claimed) {
        results.push({ webhook_id: hook.id, status: 'skipped_duplicate' });
        continue;
      }

      // Per-endpoint circuit breaker (in-memory por isolate). Chave = hostname
      // do webhook: várias URLs do mesmo host compartilham o breaker, e um host
      // instável não trava dispatchers de outros hosts.
      let breakerHost = "unknown";
      try { breakerHost = new URL(hook.url).host; } catch { /* url malformada — cai no fetch e falha */ }
      const breaker = getBreaker(`webhook:${breakerHost}`);

      const metricEndpoint = endpointHost(hook.url);
      const bodyBytes = new TextEncoder().encode(bodyJson).length;
      // Uma linha de métrica por tentativa (não lança; ver _shared/delivery-metrics.ts).
      const track = (m: { http_status?: number | null; duration_ms?: number | null; success: boolean; error_class?: string; error_message?: string }) =>
        recordDeliveryMetric(supabase, {
          request_id: requestId, direction: "outbound", source: "webhook-dispatcher",
          event_type: event, endpoint: metricEndpoint, attempt, payload_bytes: bodyBytes, ...m,
        });

      while (attempt < max && !success) {
        attempt++;
        let metricRecorded = false;

        // Se o circuito está aberto para este host, não tenta a chamada HTTP:
        // registramos falha "circuit_open" na tabela de deliveries e saímos do
        // loop para não desperdiçar retries em endpoint sabidamente derrubado.
        if (!breaker.canRequest()) {
          await supabase.from("webhook_deliveries").insert({
            webhook_id: hook.id, event, payload: payload ?? null, payload_hash: phash,
            status_code: null, response_body_truncated: "circuit_open",
            attempt, success: false, error_message: `circuit_open:${breakerHost}`,
          });
          await track({ success: false, error_class: "CircuitOpen", error_message: `circuit_open:${breakerHost}` });
          break;
        }

        try {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            "User-Agent": "PromoGifts-Webhooks/1.0",
            "X-Event": event,
            "X-Webhook-Id": hook.id,
            "X-Delivery-Attempt": String(attempt),
            "X-Contract-Version": hookContractVersion,
          };
          const secret = hook.secret_ref ? Deno.env.get(hook.secret_ref) : null;
          // fix_version=2026-07-09-webhook-header-compat: lê signature_header do registro (x-webhook-signature para Champions V2)
          const _sigHdr = ((hook as {signature_header?: string}).signature_header) ?? "X-Signature-256";
          if (secret) headers[_sigHdr] = "sha256=" + await hmacSign(bodyJson, secret);

          // ACH-009 / etapa 044: destino fora da lista liberada não recebe o evento.
          // A recusa fica gravada em webhook_deliveries para o admin ver na tela.
          const _host = (() => { try { return new URL(hook.url).hostname; } catch { return hook.url; } })();
          const _allow = await resolveAllowlistMode(supabase, _host);
          if (_allow.mode === "block") {
            console.error(JSON.stringify({
              level: "error", context: "allowlist", mode: "enforce",
              verdict: "blocked", host: _host,
              reason: _allow.reason, webhook_id: hook.id, event,
            }));
            await supabase.from("webhook_deliveries").insert({
              webhook_id: hook.id, event, payload: payload ?? null, payload_hash: phash,
              status_code: null, response_body_truncated: `allowlist_blocked:${_host}`,
              attempt, success: false,
              error_message:
                `allowlist_blocked: o host ${_host} não está liberado para webhooks de saída. ` +
                `Libere-o em Webhooks → Destinos permitidos para reativar as entregas.`,
            });
            await track({ success: false, error_class: "AllowlistBlocked", error_message: `allowlist_blocked:${_host}` });
            results.push({ webhook_id: hook.id, status: "allowlist_blocked", attempt });
            break; // não tenta retry — a URL é a causa, não a rede
          }
          if (_allow.mode === "observe") {
            console.log(JSON.stringify({ level: "warn", context: "allowlist", verdict: "would-block",
              host: _host, webhook_id: hook.id, event }));
          } else {
            console.log(JSON.stringify({ level: "info", context: "allowlist", verdict: "pass",
              host: _host, webhook_id: hook.id }));
          }

          const fetchStartedAt = performance.now();
          const res = await fetch(hook.url, { method: "POST", headers, body: bodyJson,
            signal: AbortSignal.timeout(WEBHOOK_FETCH_TIMEOUT_MS) });
          const respText = (await res.text()).slice(0, 4000);
          metricRecorded = true;
          await track({
            http_status: res.status, duration_ms: performance.now() - fetchStartedAt, success: res.ok,
            error_class: res.ok ? undefined : "HttpError", error_message: res.ok ? undefined : `HTTP ${res.status}`,
          });

          const { error: insertErr } = await supabase.from("webhook_deliveries").insert({
            webhook_id: hook.id,
            event,
            payload: payload ?? null,
            payload_hash: phash,
            status_code: res.status,
            response_body_truncated: respText,
            attempt,
            success: res.ok,
            error_message: res.ok ? null : `HTTP ${res.status}`,
          });

          if (res.ok) {
            breaker.recordSuccess();
            if (!insertErr) {
              deliveryRowInserted = true;
            } else {
              // Delivery succeeded but the dedup row was not written — log at
              // critical level so an on-call can investigate. The lock is NOT
              // released in this case so the dedup window remains active.
              console.error('[webhook-dispatcher] CRITICAL: delivery row INSERT failed after 2xx; lock will not be released', insertErr);
            }
            success = true;
            await supabase.from("outbound_webhooks").update({
              last_triggered_at: new Date().toISOString(),
              total_success: (hook.total_success ?? 0) + 1,
              consecutive_failures: 0,
            }).eq("id", hook.id);
            results.push({ webhook_id: hook.id, status: "success", attempt });
          } else {
            // HTTP 5xx conta pro breaker; 4xx é problema do payload/rota,
            // não instabilidade de infra — não penaliza o host.
            if (res.status >= 500) breaker.recordFailure();
            if (attempt < max) {
              const delay = (backoff[attempt - 1] ?? backoff[backoff.length - 1] ?? 30) * 1000;
              await new Promise((r) => setTimeout(r, delay));
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Erro desconhecido";
          // Falha de rede/timeout = candidato clássico ao circuit breaker.
          breaker.recordFailure();
          await supabase.from("webhook_deliveries").insert({
            webhook_id: hook.id, event, payload: payload ?? null, payload_hash: phash,
            status_code: null, response_body_truncated: msg.slice(0, 4000),
            attempt, success: false, error_message: msg,
          });
          if (!metricRecorded) {
            await track({ success: false, error_class: err instanceof Error ? err.name : "Error", error_message: msg });
          }
          if (attempt < max) {
            const delay = (backoff[attempt - 1] ?? 30) * 1000;
            await new Promise((r) => setTimeout(r, delay));
          }
        }
      }


      // Release delivery lock so failed deliveries can be retried by the next
      // dispatcher invocation. On success the delivery row acts as the dedup;
      // on failure releasing the lock allows a future retry cycle to proceed.
      // Release the lock only when it is safe to do so:
      //  - On failure: always release so the next retry cycle can re-claim.
      //  - On success: release only after the delivery row was durably written.
      //    If the INSERT failed after a 2xx response the lock is intentionally
      //    kept so the dedup window stays active (no delivery row = no proof of
      //    delivery; keeping the lock prevents an immediate re-dispatch).
      if (phash && !claimErr && (!success || deliveryRowInserted)) {
        const { error: releaseErr } = await supabase.rpc('release_webhook_delivery_lock', {
          p_webhook_id: hook.id,
          p_payload_hash: phash,
        });
        if (releaseErr) console.warn('[webhook-dispatcher] release_webhook_delivery_lock error:', releaseErr);
      }

      if (!success) {
        const newConsecutive = (hook.consecutive_failures ?? 0) + 1;
        const shouldAutoDisable = !replayHookId && newConsecutive >= CIRCUIT_BREAKER_THRESHOLD && hook.active;
        const updatePayload: Record<string, unknown> = {
          total_failure: (hook.total_failure ?? 0) + 1,
          consecutive_failures: newConsecutive,
        };
        if (shouldAutoDisable) {
          updatePayload.active = false;
          updatePayload.auto_disabled_at = new Date().toISOString();
          updatePayload.auto_disabled_reason = `${newConsecutive} falhas consecutivas (circuit breaker)`;
        }
        await supabase.from("outbound_webhooks").update(updatePayload).eq("id", hook.id);
        results.push({
          webhook_id: hook.id,
          status: "failed",
          attempts: attempt,
          consecutive_failures: newConsecutive,
          auto_disabled: shouldAutoDisable,
        });
      }
    }

    return new Response(JSON.stringify({ ok: true, dispatched: hooks.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return safeErrorResponse(err, { corsHeaders, logLabel: "[webhook-dispatcher]" });
  }
});
