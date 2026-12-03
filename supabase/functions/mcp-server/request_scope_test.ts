// Regressão: o contexto de autenticação (escopo da chave) é por requisição.
// Antes, index.ts guardava o AuthCtx numa variável de módulo (currentCtx) e a
// lia dentro da ferramenta depois dos awaits do mcp-lite (leitura do corpo):
// uma requisição concorrente de outra chave trocava o escopo (A executava com
// a identidade de B) ou recebia contexto nulo.
import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://mcp-test.local");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");

const KEYS: Record<string, { key_id: string; scopes: string[] }> = {
  "chave-a-somente-leitura-0001": { key_id: "aaaaaaaa-0000-0000-0000-000000000001", scopes: ["quotes:read"] },
  "chave-b-sem-escopo-000000002": { key_id: "bbbbbbbb-0000-0000-0000-000000000002", scopes: [] },
};

globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (url.pathname.endsWith("/rpc/validate_mcp_key")) {
    const { _key_plain } = await req.json();
    const k = KEYS[_key_plain];
    const rows = k ? [{ ...k, block_reason: null, created_by: null }] : [];
    return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  // admin_audit_log e demais escritas: aceitas sem corpo.
  return new Response(null, { status: 201 });
};

let appFetch: ((req: Request) => Promise<Response>) | null = null;
// index.ts chama Deno.serve(app.fetch) ao carregar: capturamos o handler.
(Deno as unknown as { serve: unknown }).serve = (h: (req: Request) => Promise<Response>) => {
  appFetch = h;
  return { finished: Promise.resolve(), shutdown: async () => {} };
};
await import("./index.ts");

function pingBody(id: number) {
  return JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "ping", arguments: {} } });
}

/** Corpo que só é entregue quando `release()` é chamado; `reading` resolve quando o servidor começa a lê-lo. */
function gatedBody(text: string) {
  let release!: () => void;
  let markReading!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const reading = new Promise<void>((r) => (markReading = r));
  let sent = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (sent) return controller.close();
      markReading();
      await gate;
      controller.enqueue(new TextEncoder().encode(text));
      sent = true;
    },
  }, { highWaterMark: 0 }); // sem leitura antecipada: pull só roda quando o servidor lê
  return { stream, release, reading };
}

function mcpRequest(key: string, body: BodyInit, accept = "application/json") {
  return new Request("http://mcp-test.local/mcp-server", {
    method: "POST",
    headers: { "x-mcp-key": key, "Content-Type": "application/json", Accept: accept },
    body,
    // @ts-ignore duplex é exigido para corpo em stream
    duplex: "half",
  });
}

Deno.test("requisições concorrentes de chaves diferentes mantêm cada uma o próprio escopo", async () => {
  const a = gatedBody(pingBody(1));
  const b = gatedBody(pingBody(2));

  // A autentica e para lendo o corpo; B autentica depois (seria o último a gravar o global).
  const resA = appFetch!(mcpRequest("chave-a-somente-leitura-0001", a.stream));
  await a.reading;
  const resB = appFetch!(mcpRequest("chave-b-sem-escopo-000000002", b.stream));
  await b.reading;

  // A termina primeiro, com B ainda em voo.
  a.release();
  const textA = await (await resA).text();
  b.release();
  const textB = await (await resB).text();

  assertStringIncludes(textA, "pong (key aaaaaaaa");
  assertStringIncludes(textA, "scopes: quotes:read");
  assertStringIncludes(textB, "pong (key bbbbbbbb");
  assertEquals(textA.includes("bbbbbbbb"), false);
  assertEquals(textB.includes("aaaaaaaa"), false);
});

Deno.test("caminho SSE (Accept: text/event-stream) também entrega o contexto à ferramenta", async () => {
  const res = await appFetch!(
    mcpRequest("chave-a-somente-leitura-0001", pingBody(3), "application/json, text/event-stream"),
  );
  const text = await res.text();
  assertStringIncludes(text, "pong (key aaaaaaaa");
  assertEquals(text.includes("MCP_UNAUTHENTICATED"), false);
});
