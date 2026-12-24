/**
 * Edge Function: app-vitals-ingest
 *
 * Coletor de Web Vitals reais dos usuários. O front (src/lib/telemetry/vitalsIngest.ts) envia um lote
 * por visibilitychange/pagehide, já amostrado em 10% no cliente (navigationMetrics). Aqui só validamos
 * e gravamos via record_app_vital() (EXECUTE só service_role) em public.app_vitals, que alimenta o card
 * "Web Vitals" de /admin/telemetria (get_app_health_summary -> web_vitals).
 *
 * Segurança:
 *   - verify_jwt = true (config.toml) + authenticateRequest: só usuário logado grava.
 *   - user_id vem do JWT, nunca do corpo (não é forjável).
 *   - Payload validado com zod; no máximo 20 métricas por lote; page_url sem query string.
 *   - Sem segredos neste arquivo.
 *
 * Body: { metrics: [{ name, value, rating?, route?, request_id? }] }
 */
import { getCorsHeaders } from "../_shared/cors.ts";
import { authenticateRequest, authErrorResponse } from "../_shared/auth.ts";
import { getOrCreateRequestId, REQUEST_ID_HEADER } from "../_shared/request-id.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { z } from "../_shared/zod-validate.ts";

const VITAL_NAMES = ["cls", "inp_approx", "lcp", "ttfb"] as const;

const MetricSchema = z.object({
  name: z.enum(VITAL_NAMES),
  value: z.number().finite().min(0).max(1_000_000),
  rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
  route: z.string().max(512).optional(),
  request_id: z.string().max(128).optional(),
});

const BodySchema = z.object({
  metrics: z.array(MetricSchema).min(1).max(20),
});

/** Só o pathname: query string e hash podem carregar PII. */
function toRoute(route: string | undefined): string | null {
  if (!route) return null;
  const path = route.split(/[?#]/)[0];
  return path.startsWith("/") ? path.slice(0, 512) : null;
}

function json(body: unknown, status: number, corsHeaders: Record<string, string>, requestId: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", [REQUEST_ID_HEADER]: requestId },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  const requestId = getOrCreateRequestId(req);
  const corsHeaders = getCorsHeaders(req);
  const log = createStructuredLogger({ fn: "app-vitals-ingest", requestId, req });

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...corsHeaders, [REQUEST_ID_HEADER]: requestId } });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, corsHeaders, requestId);

  let user;
  try {
    user = await authenticateRequest(req);
  } catch (err) {
    if (typeof err === "object" && err !== null && typeof (err as { status?: unknown }).status === "number") {
      return authErrorResponse(err as { status: number; message?: string }, corsHeaders);
    }
    log.error("auth_error", { error: String(err) });
    return json({ error: "internal_error" }, 500, corsHeaders, requestId);
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400, corsHeaders, requestId);
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return json({ error: "invalid_payload" }, 400, corsHeaders, requestId);

  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 512) || null;

  const results = await Promise.all(
    parsed.data.metrics.map((metric) =>
      user.localServiceClient.rpc("record_app_vital", {
        _name: metric.name,
        _value: metric.value,
        _rating: metric.rating ?? null,
        _req_id: metric.request_id ?? requestId,
        _url: toRoute(metric.route),
        _ua: userAgent,
        _uid: user.userId,
      }),
    ),
  );

  const failed = results.filter((r) => r.error).length;
  if (failed === results.length) {
    log.error("insert_failed", { metrics: results.length });
    return json({ ok: false, error: "insert_failed" }, 500, corsHeaders, requestId);
  }
  return json({ ok: true, stored: results.length - failed, failed }, 200, corsHeaders, requestId);
});
