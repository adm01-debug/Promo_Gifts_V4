// Contrato de entrada do MCP. É JSON-RPC: argumento inválido volta como erro da ferramenta,
// não como o 422 `{ code, message, fields }` das funções REST.
import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.env.set("SUPABASE_URL", "http://mcp-test.local");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");

const KEY = "chave-de-leitura-de-teste-001";
let quoteReads = 0;

globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (url.pathname.endsWith("/rpc/validate_mcp_key")) {
    const { _key_plain } = await req.json();
    const rows = _key_plain === KEY
      ? [{ key_id: "aaaaaaaa-0000-0000-0000-000000000001", scopes: ["quotes:read"], block_reason: null, created_by: null }]
      : [];
    return new Response(JSON.stringify(rows), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (url.pathname.includes("/quotes")) quoteReads++;
  return new Response(null, { status: 201 });
};

let appFetch: ((req: Request) => Promise<Response>) | null = null;
(Deno as unknown as { serve: unknown }).serve = (h: (req: Request) => Promise<Response>) => {
  appFetch = h;
  return { finished: Promise.resolve(), shutdown: async () => {} };
};
await import("./index.ts");

async function post(body: string, key = KEY) {
  const res = await appFetch!(
    new Request("http://mcp-test.local/mcp-server", {
      method: "POST",
      headers: { "x-mcp-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body,
    }),
  );
  return { status: res.status, text: await res.text() };
}

const callTool = (name: string, args: unknown) =>
  post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }));

for (const [label, args, field] of [
  ["ausente", {}, "id"],
  ["vazio", { id: "" }, "id"],
  ["de tipo errado", { id: 7 }, "id"],
] as const) {
  Deno.test(`get_quote com id ${label} é recusado antes de consultar o banco`, async () => {
    const before = quoteReads;
    const { text } = await callTool("get_quote", args);
    assertStringIncludes(text, "Argumentos inválidos");
    assertStringIncludes(text, `${field}: `);
    assertEquals(quoteReads, before);
  });
}

Deno.test("JSON quebrado volta como erro JSON-RPC, sem 500", async () => {
  const { status, text } = await post("{");
  assert(status < 500, `${status} ${text}`);
  assertStringIncludes(text, '"error"');
});

Deno.test("sem chave válida → 401 antes de ler o corpo", async () => {
  const { status } = await post("{", "chave-inexistente-000000000000");
  assertEquals(status, 401);
});
