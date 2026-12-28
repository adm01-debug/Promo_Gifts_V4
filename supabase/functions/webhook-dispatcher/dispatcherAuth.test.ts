// Autenticação do webhook-dispatcher pelo HANDLER REAL (index.ts), com rede falsa.
// Gatilhos e crons entram com x-dispatcher-secret; a tela de admin entra com o
// login do usuário (supervisor ou acima), que é o único modo de testar e reenviar.
import { assertEquals } from "jsr:@std/assert@^0.224.0";

const APP = "http://app.local";
const SECRET = "segredo-de-teste-do-dispatcher";
const HOOK_ID = "22222222-2222-4222-8222-222222222222";
let ROLE = "supervisor";
const restCalls: string[] = [];

Deno.env.set("SUPABASE_URL", APP);
Deno.env.set("SUPABASE_ANON_KEY", "anon");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "svc");
Deno.env.set("WEBHOOK_DISPATCHER_SECRET", SECRET);

const json = (b: unknown) =>
  new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } });

globalThis.fetch = ((input: Request | URL | string) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("/auth/v1/user")) {
    return Promise.resolve(
      json({ id: "11111111-1111-4111-8111-111111111111", aud: "authenticated" }),
    );
  }
  if (url.includes("/rest/v1/user_roles")) return Promise.resolve(json([{ role: ROLE }]));
  if (url.includes("/rest/v1/outbound_webhooks")) restCalls.push(url);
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

async function call(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  restCalls.length = 0;
  const res = await handler(
    new Request("http://edge.local/webhook-dispatcher", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json(), queries: restCalls.length };
}

const dispatch = { event: "quote.created", payload: { id: "q1" } };
const testMode = { ...dispatch, test_mode: true, test_webhook_id: HOOK_ID };
const login = { authorization: "Bearer jwt-do-usuario" };
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test("sem segredo e sem login: 401, sem consultar webhooks", opts, async () => {
  const r = await call(dispatch);
  assertEquals(r.status, 401);
  assertEquals(r.queries, 0);
});

Deno.test("segredo errado: 401, mesmo com login de supervisor", opts, async () => {
  ROLE = "supervisor";
  for (const incoming of ["outro-segredo", ""]) {
    const r = await call(dispatch, { ...login, "x-dispatcher-secret": incoming });
    assertEquals(r.status, 401);
    assertEquals(r.queries, 0);
  }
});

Deno.test("segredo certo: dispara para os webhooks ativos", opts, async () => {
  const r = await call(dispatch, { "x-dispatcher-secret": SECRET });
  assertEquals(r.status, 200);
  assertEquals(r.queries, 1);
});

Deno.test("segredo não permite teste nem reenvio: exige usuário", opts, async () => {
  for (const body of [testMode, { ...dispatch, replay_delivery_id: HOOK_ID }]) {
    const r = await call(body, { "x-dispatcher-secret": SECRET });
    assertEquals(r.status, 403);
    assertEquals(r.body.error, "user_context_required");
    assertEquals(r.queries, 0);
  }
});

Deno.test("login abaixo de supervisor: 403", opts, async () => {
  for (const role of ["vendedor", "coordenador", "agente"]) {
    ROLE = role;
    const r = await call(testMode, login);
    assertEquals(r.status, 403, role);
    assertEquals(r.body.error, "insufficient_role", role);
    assertEquals(r.queries, 0, role);
  }
});

Deno.test("login de supervisor testa o webhook pela tela, sem o segredo", opts, async () => {
  ROLE = "supervisor";
  const r = await call(testMode, login);
  // passou da autenticação e chegou a procurar o webhook (que não existe aqui)
  assertEquals(r.status, 404);
  assertEquals(r.queries, 1);
});
