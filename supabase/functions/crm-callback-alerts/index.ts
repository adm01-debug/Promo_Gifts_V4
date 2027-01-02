/**
 * crm-callback-alerts
 * --------------------------------------------------------------
 * Cron job (recomendado: 1x/min) que varre `crm_callback_events`
 * dos últimos N minutos, calcula taxa de falha/exhausted e avisa os
 * administradores no sino do Gifts quando ultrapassa limiares
 * configuráveis. Um aviso por hora e gravidade, para cada um. O Sentry
 * é opcional: só recebe se SENTRY_DSN_SERVER estiver cadastrada.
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
 * Auth: verify_jwt=false (cron server-side).
 */
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { buildPublicCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
import { authorizeCron, constantTimeEqual } from "../_shared/dispatcher-auth.ts";
import { fetchWithBreaker, CircuitOpenError, circuitOpenResponse } from "../_shared/external-fetch.ts";
import { resolveCredential } from "../_shared/credentials.ts";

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

async function sendSentry(
  dsn: string,
  ev: {
    level: "warning" | "error";
    message: string;
    tags: Record<string, string>;
    extra: Record<string, unknown>;
    fingerprint: string[];
  },
) {
  // Parse DSN: https://<pubkey>@<host>/<project_id>
  const m = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!m) throw new Error("invalid_sentry_dsn");
  const [, publicKey, host, projectId] = m;
  const url = `https://${host}/api/${projectId}/envelope/`;
  const eventId = crypto.randomUUID().replace(/-/g, "");
  const now = new Date().toISOString();
  const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: now, dsn });
  const itemHeader = JSON.stringify({ type: "event" });
  const item = JSON.stringify({
    event_id: eventId,
    timestamp: now,
    platform: "javascript",
    logger: "crm-callback-alerts",
    level: ev.level,
    message: { formatted: ev.message },
    tags: ev.tags,
    extra: ev.extra,
    fingerprint: ev.fingerprint,
  });
  const body = `${envelopeHeader}\n${itemHeader}\n${item}`;
  const res = await fetchWithBreaker("sentry", url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth":
        `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=deno-fetch/1.0`,
    },
    body,
  });
  return { status: res.status, event_id: eventId };
}

/** Uma linha por administrador e por hora; repetição na mesma hora é ignorada pelo banco. */
export function bellRows(
  adminIds: string[],
  alert: { severity: "warning" | "error"; failed: number; total: number; windowMinutes: number },
  now = new Date(),
) {
  const hour = now.toISOString().slice(0, 13);
  return adminIds.map((userId) => ({
    user_id: userId,
    title: alert.severity === "error"
      ? "Retorno do Champions com falha"
      : "Retorno do Champions com falhas acima do normal",
    message: `${alert.failed} de ${alert.total} avisos do Promo Champions não foram aplicados nos orçamentos ` +
      `nos últimos ${alert.windowMinutes} minutos.`,
    type: alert.severity,
    category: "integrations",
    action_url: "/admin/conexoes",
    metadata: { source: "crm-callback-alerts", severity: alert.severity, hour },
    idempotency_key: `crm-callback-alerts:${alert.severity}:${hour}:${userId}`,
  }));
}

export async function handler(req: Request): Promise<Response> {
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

  // 4) avisar no sino. Falha aqui vira erro 500: alerta que não avisa não pode parecer certo.
  let bell: { sent: number } | { skipped: string } = { skipped: "no_alert" };
  if (severity !== "ok") {
    const { data: admins, error: adminsErr } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    if (adminsErr) {
      log.error("crm_alerts_admins_failed", { err: adminsErr });
      return log.respond(json(500, { error: "bell_failed", ...summary }));
    }
    const adminIds = [...new Set((admins ?? []).map((a: { user_id: string }) => a.user_id))];
    const { data: sent, error: bellErr } = await admin
      .from("workspace_notifications")
      .upsert(bellRows(adminIds, { severity, failed, total: counts.total, windowMinutes: cfg.window_minutes }), {
        onConflict: "idempotency_key",
        ignoreDuplicates: true,
      })
      .select("id");
    if (bellErr) {
      log.error("crm_alerts_bell_failed", { err: bellErr });
      return log.respond(json(500, { error: "bell_failed", ...summary }));
    }
    bell = { sent: sent?.length ?? 0 };
  }

  // 5) Sentry, se houver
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

  return log.respond(json(200, { ...summary, bell, sentry }));
}

if (import.meta.main) Deno.serve(handler);
