/**
 * crm-callback-alerts
 * --------------------------------------------------------------
 * Cron job (recomendado: 1x/min) que varre `crm_callback_events`
 * dos últimos N minutos, calcula taxa de falha/exhausted e dispara
 * evento no Sentry quando ultrapassa limiares configuráveis.
 *
 * Thresholds vêm de `system_settings` (chave `crm_callback_alerts`):
 *   {
 *     window_minutes: 5,
 *     min_events: 5,            // ignora se volume for baixo
 *     failure_pct_warn: 20,     // % (warning)
 *     failure_pct_error: 40,    // % (error)
 *     exhausted_abs_error: 3,   // count absoluto de exhausted
 *   }
 * Defaults aplicados quando a chave não existir.
 *
 * Auth: verify_jwt=false (cron server-side). Sem SENTRY_DSN_SERVER → dry-run.
 */
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { buildPublicCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { authorizeCron, constantTimeEqual } from "../_shared/dispatcher-auth.ts";
import { fetchWithBreaker, CircuitOpenError, circuitOpenResponse } from "../_shared/external-fetch.ts";
import { resolveCredential } from "../_shared/credentials.ts";
import { buildSentryEnvelope, type TrackedError } from "../_shared/error-report.ts";

const CORS = buildPublicCorsHeaders();

interface Thresholds {
  window_minutes: number;
  min_events: number;
  failure_pct_warn: number;
  failure_pct_error: number;
  exhausted_abs_error: number;
}
const DEFAULTS: Thresholds = {
  window_minutes: 5,
  min_events: 5,
  failure_pct_warn: 20,
  failure_pct_error: 40,
  exhausted_abs_error: 3,
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

async function sendSentry(dsn: string, ev: Omit<TrackedError, "logger">) {
  const { eventId, url, headers, body } = buildSentryEnvelope(dsn, {
    ...ev,
    logger: "crm-callback-alerts",
  });
  const res = await fetchWithBreaker("sentry", url, { method: "POST", headers, body });
  return { status: res.status, event_id: eventId };
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req, { public: true });
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "crm-callback-alerts", requestId, req });

  if (req.method !== "GET" && req.method !== "POST") {
    return log.respond(json(405, { error: "method_not_allowed" }));
  }

  const url = Deno.env.get("SUPABASE_URL");
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !svc) return log.respond(json(500, { error: "missing_env" }));

  // A chamada canônica vem do pg_cron com a service role no Bearer (ver
  // docs/sql/crm_callback_alerts_cron.sql). Antes este endpoint verify_jwt=false
  // aceitava qualquer caller e expunha volumetria do CRM/disparava Sentry.
  // 2026-12-24: o pg_cron não tem como ler a service role (não existe
  // `SUPABASE_SERVICE_ROLE_KEY` no vault), então o job `crm_callback_alerts`
  // da migration `20261224120000_cron_crm_callback_alerts.sql` autentica por
  // `x-cron-secret` = vault `CRON_SECRET`, o padrão vigente dos crons do
  // projeto. O Bearer service_role continua aceito para chamada manual.
  const cronSecret = req.headers.get("x-cron-secret") ?? "";
  const cronOk = cronSecret
    ? (
        await authorizeCron(req, {
          corsHeaders: CORS,
          secretEnvName: "CRON_SECRET",
          headerName: "x-cron-secret",
        })
      ).ok
    : false;

  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!cronOk && (!bearer || !constantTimeEqual(bearer, svc))) {
    log.warn("crm_alerts_unauthorized");
    return log.respond(json(401, { error: "unauthorized" }));
  }
  const admin = createClient(url, svc, { auth: { persistSession: false } });

  // 1) carregar thresholds
  let cfg: Thresholds = { ...DEFAULTS };
  const { data: sett } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", "crm_callback_alerts")
    .maybeSingle();
  if (sett?.value && typeof sett.value === "object") {
    cfg = { ...DEFAULTS, ...(sett.value as Partial<Thresholds>) };
  }

  // 2) contar eventos por result na janela
  const sinceIso = new Date(Date.now() - cfg.window_minutes * 60_000).toISOString();
  const { data: rows, error } = await admin
    .from("crm_callback_events")
    .select("result")
    .gte("received_at", sinceIso);
  if (error) {
    log.error("crm_alerts_read_failed", { err: error });
    return log.respond(json(500, { error: "read_failed" }));
  }

  const counts = { applied: 0, error: 0, exhausted: 0, duplicate_ignored: 0, other: 0, total: 0 };
  for (const r of rows ?? []) {
    counts.total++;
    if (r.result === "applied") counts.applied++;
    else if (r.result === "error") counts.error++;
    else if (r.result === "exhausted") counts.exhausted++;
    else if (r.result === "duplicate_ignored") counts.duplicate_ignored++;
    else counts.other++;
  }
  const failed = counts.error + counts.exhausted;
  const failure_pct = counts.total > 0 ? (100 * failed) / counts.total : 0;

  // 3) decidir severidade
  let severity: "ok" | "warning" | "error" = "ok";
  const reasons: string[] = [];
  if (counts.total >= cfg.min_events) {
    if (failure_pct >= cfg.failure_pct_error) {
      severity = "error";
      reasons.push(`failure_pct>=${cfg.failure_pct_error}`);
    } else if (failure_pct >= cfg.failure_pct_warn) {
      severity = "warning";
      reasons.push(`failure_pct>=${cfg.failure_pct_warn}`);
    }
  }
  if (counts.exhausted >= cfg.exhausted_abs_error) {
    severity = "error";
    reasons.push(`exhausted>=${cfg.exhausted_abs_error}`);
  }

  const summary = {
    request_id: requestId,
    window_minutes: cfg.window_minutes,
    counts,
    failure_pct: Number(failure_pct.toFixed(2)),
    severity,
    reasons,
    cfg,
  };
  log.info("crm_alerts_summary", summary);

  // 4) enviar para Sentry se severity > ok
  const { value: dsn } = await resolveCredential("SENTRY_DSN_SERVER");
  let sentry: any = { skipped: severity === "ok" ? "no_alert" : "no_dsn" };
  if (severity !== "ok" && dsn) {
    try {
      sentry = await sendSentry(dsn, {
        level: severity,
        message: `CRM callbacks: ${severity} — ${reasons.join(", ")} (failure_pct=${failure_pct.toFixed(1)}%, exhausted=${counts.exhausted}/${counts.total})`,
        tags: { alert: "crm_callback", source: "crm-callback-alerts", severity },
        extra: summary,
        fingerprint: ["crm-callback-alerts", severity, ...reasons],
      });
    } catch (e) {
      log.error("crm_alerts_sentry_failed", { err: (e as Error).message });
      sentry = { error: (e as Error).message };
    }
  }

  return log.respond(json(200, { ...summary, sentry }));
});
