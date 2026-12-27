/** Função real `magazine-reader-state-write` com o banco simulado por `fetch`. */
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

const state = { token: TOKEN, fingerprint: "f".repeat(32), lastPageIndex: 3, bookmarks: [1, 3] };
const published = () => json([{ id: "m1" }]);

Deno.test("marcador negativo: 400 sem gravar", opts, async () => {
  scenario();
  assertEquals((await send({ ...state, bookmarks: [-1] })).status, 400);
  assertEquals(called("magazine_reader_state").length, 0);
});

Deno.test("revista fora do ar: 401 sem gravar", opts, async () => {
  scenario();
  assertEquals((await send(state)).status, 401);
  assertEquals(called("magazine_reader_state").length, 0);
});

Deno.test("grava pelo hash do token, nunca pelo token", opts, async () => {
  scenario({ magazines: published });
  assertEquals((await send(state)).status, 200);
  const saved = JSON.stringify(called("magazine_reader_state", "POST")[0].body);
  assert(!saved.includes(TOKEN));
  assert(saved.includes('"last_page_index":3'));
});

Deno.test("sem permissão no banco: 503 sync_disabled", opts, async () => {
  scenario({
    magazines: published,
    magazine_reader_state: () => json({ code: "42501", message: "denied" }, 403),
  });
  const res = await send(state);
  assertEquals([res.status, res.body.error], [503, "sync_disabled"]);
});
