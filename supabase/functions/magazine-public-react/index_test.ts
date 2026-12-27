/** Função real `magazine-public-react` com o banco simulado por `fetch`. */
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

const reaction = { token: TOKEN, fingerprint: "f".repeat(32), kind: "like" };
const published = () => json([{ id: "m1" }]);

Deno.test("só aceita POST e reação conhecida", opts, async () => {
  scenario();
  assertEquals((await send(null, "GET")).status, 405);
  assertEquals((await send({ ...reaction, kind: "outra" })).status, 400);
  assertEquals(called("magazine_public_reactions").length, 0);
});

Deno.test("sem o salt de IP configurado: 503 e nada gravado", opts, async () => {
  Deno.env.delete("MAGAZINE_IP_SALT");
  scenario({ magazines: published });
  assertEquals((await send(reaction)).status, 503);
  assertEquals(called("magazine_public_reactions", "POST").length, 0);
});

Deno.test("primeira reação grava com IP pseudonimizado", opts, async () => {
  Deno.env.set("MAGAZINE_IP_SALT", "sal-de-teste");
  scenario({ magazines: published });
  const res = await send(reaction);
  assertEquals(res.body.toggled, "added");
  const inserted = JSON.stringify(called("magazine_public_reactions", "POST")[0].body);
  assert(!inserted.includes("203.0.113"));
});

Deno.test("repetir a mesma reação remove", opts, async () => {
  Deno.env.set("MAGAZINE_IP_SALT", "sal-de-teste");
  scenario({
    magazines: published,
    magazine_public_reactions: (call) => json(call.method === "GET" ? [{ id: "r1" }] : []),
  });
  assertEquals((await send(reaction)).body.toggled, "removed");
  assertEquals(called("magazine_public_reactions", "DELETE")[0].search.get("id"), "eq.r1");
});

Deno.test("revista fora do ar: 401", opts, async () => {
  scenario();
  assertEquals((await send(reaction)).status, 401);
  assertEquals(called("magazine_public_reactions").length, 0);
});
