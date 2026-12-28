// Autenticação do connections-auto-test pelo HANDLER REAL (index.ts), com rede falsa.
// O cron só roda com o x-cron-secret do vault; sem ele nada é lido nem testado.
import { assertEquals } from "jsr:@std/assert@^0.224.0";

const APP = "http://app.local";
const SECRET = "segredo-de-teste-do-cron";
const calls: string[] = [];

Deno.env.set("SUPABASE_URL", APP);
Deno.env.set("SUPABASE_ANON_KEY", "anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "svc");
Deno.env.delete("CONNECTIONS_AUTO_TEST_SECRET");

const json = (b: unknown) =>
  new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } });

globalThis.fetch = ((input: Request | URL | string) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  calls.push(url);
  if (url.includes("/rpc/get_edge_function_secret")) return Promise.resolve(json(SECRET));
  return Promise.resolve(json([]));
}) as typeof fetch;

let handler!: (req: Request) => Promise<Response>;
const realServe = Deno.serve;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: typeof handler) => {
  handler = h;
  return {};
};
await import("./index.ts");
Deno.serve = realServe;

async function call(headers: Record<string, string> = {}, method = "POST") {
  calls.length = 0;
  const res = await handler(
    new Request("http://edge.local/connections-auto-test", { method, headers }),
  );
  const text = await res.text();
  return {
    status: res.status,
    body: text ? JSON.parse(text) : null,
    leuConexoes: calls.some((u) => u.includes("/rest/v1/external_connections")),
  };
}

const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test("sem header do cron: 401 e nenhuma conexão é lida", opts, async () => {
  const r = await call();
  assertEquals(r.status, 401);
  assertEquals(r.leuConexoes, false);
});

Deno.test("segredo errado: 401 e nenhuma conexão é lida", opts, async () => {
  for (const value of ["errado", `${SECRET}x`]) {
    const r = await call({ "x-cron-secret": value });
    assertEquals(r.status, 401);
    assertEquals(r.leuConexoes, false);
  }
});

Deno.test("login de usuário não substitui o segredo do cron", opts, async () => {
  const r = await call({ authorization: "Bearer jwt-do-usuario" });
  assertEquals(r.status, 401);
  assertEquals(r.leuConexoes, false);
});

Deno.test("segredo do vault: executa e informa o que testou", opts, async () => {
  const r = await call({ "x-cron-secret": SECRET });
  assertEquals(r.status, 200);
  assertEquals(r.body, { ok: true, tested: 0, skipped: 0, ok_count: 0, failed: 0 });
  assertEquals(r.leuConexoes, true);
});

Deno.test("preflight responde sem executar", opts, async () => {
  const r = await call({}, "OPTIONS");
  assertEquals(r.status, 200);
  assertEquals(r.leuConexoes, false);
});
