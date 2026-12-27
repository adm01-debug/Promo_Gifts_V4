/** Função real `magazine-reader-state-read` com o banco simulado por `fetch`. */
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

const reader = { token: TOKEN, fingerprint: "f".repeat(32) };
const published = () => json([{ id: "m1" }]);

Deno.test("fingerprint curta: 400", opts, async () => {
  scenario();
  assertEquals((await send({ ...reader, fingerprint: "curta" })).status, 400);
});

Deno.test("revista despublicada não devolve o estado salvo", opts, async () => {
  scenario();
  assertEquals((await send(reader)).status, 401);
  assertEquals(called("magazine_reader_state").length, 0);
});

Deno.test("devolve marcadores e última página, buscando pelo hash do token", opts, async () => {
  scenario({
    magazines: published,
    magazine_reader_state: () => json([{ bookmarks: [2, 5], last_page_index: 5 }]),
  });
  const res = await send(reader);
  assertEquals([res.body.bookmarks, res.body.lastPageIndex], [[2, 5], 5]);
  const hash = called("magazine_reader_state")[0].search.get("magazine_token_hash") ?? "";
  assert(/^eq\.[a-f0-9]{64}$/.test(hash) && !hash.includes(TOKEN));
});

Deno.test("falha do banco: 503 sync_disabled", opts, async () => {
  scenario({ magazines: published, magazine_reader_state: () => json({ message: "x" }, 500) });
  const res = await send(reader);
  assertEquals([res.status, res.body.error], [503, "sync_disabled"]);
});
