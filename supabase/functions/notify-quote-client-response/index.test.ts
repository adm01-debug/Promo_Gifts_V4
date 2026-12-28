// Testes de notify-quote-client-response (ponte anon -> Promo Champions).
// Cobre: 405 metodo, 400 body invalido, 409 token sem resposta,
// 200 quando sem segredo (nao trava o cliente), post assinado ao Champions
// com envelope {event, correlation_key, payload} e header x-webhook-event.

import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SECRET = "test-secret-super-long-do-not-use-in-prod-1234567890";
const CHAMPIONS_URL = "https://rapjswienfhkobhlamxb.supabase.co/functions/v1/receive-quote-sync";
const QUOTE_ID = "11111111-2222-3333-4444-555555555555";

Deno.env.set("SUPABASE_URL", "https://fake-project.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "fake-service-role-key");
Deno.env.set("PROMO_CHAMPIONS_WEBHOOK_SECRET", SECRET);

const { handler } = await import("./index.ts") as {
  handler: (req: Request) => Promise<Response>;
};
const { invalidateCredentialCache } = await import("../_shared/credentials.ts");

interface Captured {
  url: string;
  headers: Record<string, string>;
  body: string;
}

function installFetchStub(opts: {
  tokenRow: Record<string, unknown> | null;
  quoteRow?: Record<string, unknown> | null;
  championsStatus?: number;
}): { captured: Captured[]; restore: () => void } {
  const captured: Captured[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith(CHAMPIONS_URL)) {
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((v, k) => (headers[k.toLowerCase()] = v));
      captured.push({ url, headers, body: String(init?.body ?? "") });
      return new Response("{}", { status: opts.championsStatus ?? 200 });
    }
    if (url.includes("/rest/v1/quote_approval_tokens")) {
      return new Response(JSON.stringify(opts.tokenRow), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/rest/v1/quotes")) {
      const quote = opts.quoteRow === undefined
        ? {
          id: QUOTE_ID,
          quote_number: "ORC-1",
          status: "approved",
          client_id: null,
          client_name: "ACME",
          total: 100,
          updated_at: "2026-12-06T12:00:00.000Z",
          client_response_notes: null,
        }
        : opts.quoteRow;
      return new Response(JSON.stringify(quote), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { captured, restore: () => (globalThis.fetch = original) };
}

function post(body: unknown): Request {
  return new Request("https://fake-project.supabase.co/functions/v1/notify-quote-client-response", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function respondedToken(response: string): Record<string, unknown> {
  return {
    quote_id: QUOTE_ID,
    response,
    responded_at: "2026-12-06T12:00:00.000Z",
    status: "responded",
  };
}

Deno.test("405 em GET", async () => {
  const res = await handler(new Request("https://x/f", { method: "GET" }));
  assertEquals(res.status, 405);
});

Deno.test("400 com body invalido", async () => {
  const res = await handler(post({ token: 1 }));
  assertEquals(res.status, 400);
});

Deno.test("409 quando o cliente ainda nao respondeu", async () => {
  const stub = installFetchStub({
    tokenRow: { quote_id: QUOTE_ID, response: null, responded_at: null, status: "active" },
  });
  try {
    const res = await handler(post({ token: "tok-1234567890" }));
    assertEquals(res.status, 409);
    assertEquals(stub.captured.length, 0);
  } finally {
    stub.restore();
  }
});

Deno.test("aprovado posta quote.approved assinado ao Champions", async () => {
  invalidateCredentialCache();
  const stub = installFetchStub({ tokenRow: respondedToken("approved") });
  try {
    const res = await handler(post({ token: "tok-1234567890" }));
    assertEquals(res.status, 200);
    assertEquals(stub.captured.length, 1);
    const sent = stub.captured[0];
    assertEquals(sent.headers["x-webhook-event"], "quote.approved");
    const parsed = JSON.parse(sent.body);
    assertEquals(parsed.event, "quote.approved");
    assertStringIncludes(parsed.correlation_key, `quote:${QUOTE_ID}:approved:`);
    assertEquals(parsed.payload.quote_id, QUOTE_ID);
    assertEquals(sent.headers["x-webhook-signature"].length, 64);
  } finally {
    stub.restore();
  }
});

Deno.test("recusado posta quote.rejected", async () => {
  invalidateCredentialCache();
  const stub = installFetchStub({
    tokenRow: respondedToken("rejected"),
    quoteRow: {
      id: QUOTE_ID,
      quote_number: "ORC-1",
      status: "rejected",
      client_id: null,
      client_name: "ACME",
      total: 100,
      updated_at: "2026-12-06T12:00:00.000Z",
      client_response_notes: "Prazo longo",
    },
  });
  try {
    const res = await handler(post({ token: "tok-1234567890" }));
    assertEquals(res.status, 200);
    const parsed = JSON.parse(stub.captured[0].body);
    assertEquals(parsed.event, "quote.rejected");
    assertEquals(parsed.payload.response_notes, "Prazo longo");
  } finally {
    stub.restore();
  }
});

Deno.test("sem segredo configurado responde 200 sem chamar o Champions", async () => {
  Deno.env.delete("PROMO_CHAMPIONS_WEBHOOK_SECRET");
  invalidateCredentialCache();
  const stub = installFetchStub({ tokenRow: respondedToken("approved") });
  try {
    const res = await handler(post({ token: "tok-1234567890" }));
    assertEquals(res.status, 200);
    assertEquals(stub.captured.length, 0);
  } finally {
    Deno.env.set("PROMO_CHAMPIONS_WEBHOOK_SECRET", SECRET);
    invalidateCredentialCache();
    stub.restore();
  }
});
