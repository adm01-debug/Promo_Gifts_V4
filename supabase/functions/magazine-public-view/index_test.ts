/** Função real `magazine-public-view` com o banco simulado por `fetch`. */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Handler = (req: Request) => Promise<Response>;
type Call = { method: string; path: string; search: URLSearchParams; body: unknown };

const TOKEN = "a".repeat(32);
let handler: Handler | null = null;
let calls: Call[] = [];
let routes: Record<string, (call: Call) => Response> = {};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const rateLimit = (allowed: boolean) => () =>
  json([{ allowed, remaining: allowed ? 3 : 0, reset_at: new Date(Date.now() + 60_000).toISOString() }]);
const called = (path: string, method?: string) =>
  calls.filter((c) => c.path === path && (!method || c.method === method));

async function load(): Promise<Handler> {
  if (handler) return handler;
  Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
  Object.defineProperty(Deno, "serve", { configurable: true, value: (h: Handler) => { handler = h; } });
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const body = await req.text();
    const call: Call = {
      method: req.method,
      path: url.pathname.replace("/rest/v1/", ""),
      search: url.searchParams,
      body: body ? JSON.parse(body) : null,
    };
    calls.push(call);
    return routes[call.path]?.(call) ?? json([]);
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

async function send(body: unknown, method = "POST") {
  const h = await load();
  const res = await h(new Request("https://edge.test/fn", {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  }));
  return { status: res.status, body: await res.json() };
}

function scenario(over: Record<string, (call: Call) => Response> = {}) {
  calls = [];
  routes = { "rpc/check_edge_rate_limit": rateLimit(true), ...over };
}

const opts = { sanitizeOps: false, sanitizeResources: false };

const row = {
  id: "m1",
  title: "Coleção",
  subtitle: null,
  template_id: "editorial-vogue",
  branding: {},
  content_settings: {},
  page_order: null,
  status: "published",
  magazine_items: [
    { id: "i2", product_id: "p2", position: 2 },
    { id: "i1", product_id: "p1", position: 1 },
  ],
};

Deno.test("token fora do formato: 400 sem consultar a revista", opts, async () => {
  scenario();
  assertEquals((await send({ token: "curto" })).status, 400);
  assertEquals(called("magazines").length, 0);
});

Deno.test("só entrega revista publicada e não excluída, com itens na ordem", opts, async () => {
  scenario({ magazines: () => json([row]) });
  const res = await send({ token: TOKEN });
  assertEquals(res.status, 200);
  assertEquals(res.body.items.map((i: { id: string }) => i.id), ["i1", "i2"]);
  const query = called("magazines")[0].search;
  assertEquals(query.get("status"), "eq.published");
  assertEquals(query.get("deleted_at"), "is.null");
  assertEquals(called("magazine_public_view_events", "POST").length, 1);
});

Deno.test("token desconhecido: 401, registra a tentativa sem o token nem o IP crus", opts, async () => {
  scenario();
  assertEquals((await send({ token: TOKEN })).status, 401);
  const failure = JSON.stringify(called("rpc/record_public_token_failure")[0].body);
  assert(!failure.includes(TOKEN) && !failure.includes("203.0.113"));
  assertEquals(called("magazine_public_view_events").length, 0);
});

Deno.test("acima do limite: 429 sem ler a revista", opts, async () => {
  scenario({ "rpc/check_edge_rate_limit": rateLimit(false) });
  assertEquals((await send({ token: TOKEN })).status, 429);
  assertEquals(called("magazines").length, 0);
});
