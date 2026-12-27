/**
 * crm-callback-reprocess
 * --------------------------------------------------------------
 * Reprocessa dead-letters da tabela `crm_callback_events` reaplicando os
 * eventos via RPC `public.fn_apply_crm_callback` (mesma SSOT usada por
 * `receive-crm-callback`), em vez de uma cópia local do mapeamento.
 * Idempotente: se `result='applied'` já foi setado, retorna `already_applied`.
 *
 * Modos:
 *   - single:  { event_id: UUID }
 *   - batch:   { batch: true, external_quote_id?: UUID, since?: ISO }
 *
 * Auth: admin/dev only (validate via JWT + user_roles). verify_jwt=false
 * no config para permitir controle inline.
 */
// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { z } from "npm:zod@3.23.8";
import { buildPublicCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createStructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";

const CORS = buildPublicCorsHeaders();

const BodySchema = z.union([
  z.object({ event_id: z.string().uuid() }),
  z.object({
    batch: z.literal(true),
    external_quote_id: z.string().uuid().optional(),
    since: z.string().datetime({ offset: true }).optional(),
    limit: z.number().int().min(1).max(500).default(100),
  }),
]);

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req, { public: true });
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createStructuredLogger({ fn: "crm-callback-reprocess", requestId, req });

  if (req.method !== "POST") return log.respond(json(405, { error: "method_not_allowed" }));

  // Auth: precisa ser admin ou dev
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return log.respond(json(401, { error: "unauthorized" }));
  }
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: claims, error: cErr } = await userClient.auth.getClaims(
    authHeader.slice(7),
  );
  if (cErr || !claims?.claims?.sub) {
    return log.respond(json(401, { error: "unauthorized" }));
  }
  const uid = claims.claims.sub as string;
  const admin = createClient(url, svc, { auth: { persistSession: false } });
  const { data: roles } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", uid);
  const rset = new Set((roles ?? []).map((r: any) => r.role));
  if (!rset.has("admin") && !rset.has("dev")) {
    log.warn("crm_reprocess_forbidden", { uid });
    return log.respond(json(403, { error: "forbidden" }));
  }

  // Parse
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return log.respond(json(400, { error: "invalid_json" }));
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return log.respond(json(400, { error: "invalid_payload", details: parsed.error.flatten() }));
  }
  const body = parsed.data as any;

  // Single vs batch
  let rows: any[] = [];
  if ("event_id" in body) {
    const { data, error } = await admin
      .from("crm_callback_events")
      .select("*")
      .eq("id", body.event_id)
      .maybeSingle();
    if (error) return log.respond(json(500, { error: "read_failed", message: error.message }));
    if (!data) return log.respond(json(404, { error: "not_found" }));
    rows = [data];
  } else {
    let q = admin
      .from("crm_callback_events")
      .select("*")
      .in("result", ["error", "exhausted"])
      .order("received_at", { ascending: false })
      .limit(body.limit ?? 100);
    if (body.external_quote_id) q = q.eq("external_quote_id", body.external_quote_id);
    if (body.since) q = q.gte("received_at", body.since);
    const { data, error } = await q;
    if (error) return log.respond(json(500, { error: "read_failed", message: error.message }));
    rows = data ?? [];
  }

  log.info("crm_reprocess_start", { count: rows.length, mode: "event_id" in body ? "single" : "batch" });

  let success = 0;
  let failed = 0;
  const results: Array<{ id: string; status: string; error?: string }> = [];

  for (const row of rows) {
    if (row.result === "applied") {
      results.push({ id: row.id, status: "already_applied" });
      continue;
    }
    // O texto da mudança pedida não fica no registro: quem repete o envio é o Champions.
    if (row.event_type === "change_requested") {
      results.push({ id: row.id, status: "reenvio_pelo_champions" });
      continue;
    }
    const payload = (row.payload ?? {}) as Record<string, unknown>;
    const upd = await admin.rpc("fn_apply_crm_callback", {
      p_quote_id: row.external_quote_id,
      p_event_type: row.event_type,
      p_occurred_at: row.occurred_at,
      p_approved_by: (payload.approved_by as string | undefined) ?? null,
      p_rejection_reason: (payload.rejection_reason as string | undefined) ?? null,
      p_order_id: (payload.order_id as string | undefined) ?? null,
      p_order_number: (payload.order_number as string | undefined) ?? null,
    });
    if (upd.error) {
      await admin
        .from("crm_callback_events")
        .update({ result: "error", error_message: upd.error.message })
        .eq("id", row.id);
      results.push({ id: row.id, status: "failed", error: upd.error.message });
      failed++;
      continue;
    }
    const rpcResult = (Array.isArray(upd.data) ? upd.data[0] : null) as
      | { applied?: boolean; detail?: string }
      | null;
    if (!rpcResult?.applied) {
      const detail = rpcResult?.detail ?? "quote_not_found";
      const status = detail === "quote_not_found" ? "quote_not_found" : "failed";
      await admin
        .from("crm_callback_events")
        .update({ result: "error", error_message: detail })
        .eq("id", row.id);
      results.push({ id: row.id, status, error: detail });
      failed++;
      continue;
    }
    await admin
      .from("crm_callback_events")
      .update({ result: "applied", error_message: null })
      .eq("id", row.id);
    results.push({ id: row.id, status: "reprocessed" });
    success++;
  }

  log.info("crm_reprocess_done", { processed: rows.length, success, failed });
  return log.respond(json(200, { processed: rows.length, success, failed, results }));
});
