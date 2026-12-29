// notify-quote-client-response: chamada pela pagina publica de aprovacao DEPOIS de
// submit_quote_response. Reaproveita o mesmo contrato da quote-sync-promo-champions
// (HMAC PROMO_CHAMPIONS_WEBHOOK_SECRET, envelope {event, correlation_key, payload})
// para o Promo Champions saber que o cliente aprovou/recusou — antes disso o CRM
// ficava eternamente em "aguardando cliente".
// Publica (anon), mas so aceita token valido ja respondido: nenhum dado sensivel
// sai daqui alem do que o proprio cliente acabou de ver na tela.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { parseBodyWithSchema, z } from "../_shared/zod-validate.ts";
import { buildPublicCorsHeaders } from "../_shared/cors.ts";
import { resolveCredential } from "../_shared/credentials.ts";
import { createStructuredLogger, type StructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";

import { createStructuredLogger, type StructuredLogger } from "../_shared/structured-logger.ts";
import { getOrCreateRequestId } from "../_shared/request-id.ts";
const cors = buildPublicCorsHeaders({ allowMethods: "POST, OPTIONS" });
const CHAMPIONS_URL = "https://rapjswienfhkobhlamxb.supabase.co/functions/v1/receive-quote-sync";

const Body = z.object({ token: z.string().min(8).max(256) });

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

<<<<<<< HEAD
Deno.serve(async (req) => {
  const log = createStructuredLogger({ fn: "notify-quote-client-response", requestId: getOrCreateRequestId(req), req });
  return log.respond(await handler(req, log));
});

export async function handler(req: Request, log?: StructuredLogger): Promise<Response> {
  const l = log ?? createStructuredLogger({ fn: "notify-quote-client-response", requestId: getOrCreateRequestId(req), req });
=======
Deno.serve((req) => {
  const requestId = getOrCreateRequestId(req);
  return handler(req, createStructuredLogger({ fn: "notify-quote-client-response", requestId, req }));
});

export async function handler(
  req: Request,
  logger?: StructuredLogger,
): Promise<Response> {
  const log = logger ?? createStructuredLogger({ fn: "notify-quote-client-response", requestId: getOrCreateRequestId(req), req });
>>>>>>> origin/main
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const parsed = await parseBodyWithSchema(req, Body, cors, {
    emptyBody: {},
    legacy: { json: { error: "invalid_body" }, validation: () => ({ error: "invalid_body" }) },
  });
  if ('error' in parsed) return parsed.error;

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: token, error: tokenErr } = await sb
    .from("quote_approval_tokens")
    .select("quote_id, response, responded_at, status")
    .eq("token", parsed.data.token)
    .maybeSingle();

  if (tokenErr) return json({ error: "lookup_failed" }, 500);
  if (!token?.responded_at || !token.response) {
    return json({ ok: false, error: "not_responded" }, 409);
  }

  const { data: quote, error: quoteErr } = await sb
    .from("quotes")
    .select("id, quote_number, status, client_id, client_name, total, updated_at, client_response_notes")
    .eq("id", token.quote_id)
    .maybeSingle();

  if (quoteErr) return json({ error: "lookup_failed" }, 500);
  if (!quote) return json({ ok: false, error: "quote_not_found" }, 404);

  const { value: secret } = await resolveCredential("PROMO_CHAMPIONS_WEBHOOK_SECRET");
  if (!secret) {
    // Sem segredo nao ha como assinar: responde 200 para a pagina nao travar o cliente.
<<<<<<< HEAD
    l.error("champions_secret_missing", { quote_id: quote.id });
=======
    log.error("champions_secret_missing", { quote_id: quote.id });
>>>>>>> origin/main
    return json({ ok: false, error: "champions_not_configured" }, 200);
  }

  const event = token.response === "approved" ? "quote.approved" : "quote.rejected";
  const correlationKey = `quote:${quote.id}:${token.response}:${token.responded_at}`;

  const bodyObj = {
    event,
    correlation_key: correlationKey,
    payload: {
      quote_id: quote.id,
      quote_number: quote.quote_number,
      status: quote.status,
      client_id: quote.client_id != null ? String(quote.client_id) : null,
      client_name: quote.client_name,
      total: quote.total != null ? Number(quote.total) : null,
      updated_at: quote.updated_at,
      response_notes: quote.client_response_notes,
      seller_email: null,
    },
  };
  const bodyStr = JSON.stringify(bodyObj);
  const signature = await hmacSha256Hex(secret, bodyStr);

  try {
    const resp = await fetch(CHAMPIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-signature": signature,
        "x-webhook-event": event,
        "x-correlation-key": correlationKey,
      },
      body: bodyStr,
    });
    const text = await resp.text();
    if (!resp.ok) {
<<<<<<< HEAD
      l.warn("champions_notify_failed", { quote_id: quote.id, status: resp.status, text });
=======
      log.error("champions_notify_failed", { quote_id: quote.id, upstream_status: resp.status, upstream_body: text });
>>>>>>> origin/main
      return json({ ok: false, error: "champions_rejected", status: resp.status }, 200);
    }
    return json({ ok: true, event, correlation_key: correlationKey });
  } catch (err) {
<<<<<<< HEAD
    l.warn("champions_notify_error", { quote_id: quote.id, message: (err as Error).message });
=======
    log.error("champions_notify_error", { quote_id: quote.id, err });
>>>>>>> origin/main
    return json({ ok: false, error: "network" }, 200);
  }
}
