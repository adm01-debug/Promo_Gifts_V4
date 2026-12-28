/**
 * Contrato de erro das funções com schema que não têm teste próprio, contra os
 * handlers REAIS e o Zod de produção. Só o Supabase é simulado.
 *
 * Rodar:
 *   deno test --no-lock --node-modules-dir=none --allow-env --allow-net --allow-read supabase/functions/tests/handler-contract_test.ts
 */
import { assert, assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";

const UID = "11111111-1111-4111-8111-111111111111";
const HMAC_SECRET = "segredo-de-teste";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const mock = Deno.serve({ port: 0, onListen: () => {} }, async (req) => {
  const { pathname } = new URL(req.url);
  await req.body?.cancel();
  if (pathname === "/auth/v1/user") {
    return json({ id: UID, email: "dev@exemplo.com", aud: "authenticated" });
  }
  if (pathname === "/rest/v1/rpc/check_rate_limit") return json({ allowed: true });
  if (pathname === "/rest/v1/rpc/check_edge_rate_limit") {
    return json([{ allowed: true, remaining: 9, reset_at: new Date(Date.now() + 6e4).toISOString() }]);
  }
  if (pathname === "/rest/v1/rpc/audit_rls_matrix") return json([]);
  // Cofre vazio: as funções caem no valor de ambiente.
  if (pathname === "/rest/v1/rpc/get_edge_function_secret") return json(null);
  if (pathname.startsWith("/rest/v1/rpc/")) return json(true);
  if (pathname === "/rest/v1/user_roles") return json([{ role: "dev" }]);
  if (pathname === "/rest/v1/inbound_webhook_endpoints") {
    return json([{
      id: UID,
      slug: "teste",
      source_system: "teste",
      hmac_secret_ref: "WEBHOOK_HMAC_TESTE",
      allowed_events: null,
      allowed_ips: null,
    }]);
  }
  return json([]);
});

for (const [key, value] of Object.entries({
  SUPABASE_URL: `http://localhost:${mock.addr.port}`,
  SUPABASE_SERVICE_ROLE_KEY: "test-service",
  SUPABASE_ANON_KEY: "test-anon",
  CRON_SECRET: "test-cron",
  E2E_CLEANUP_TOKEN: "test-e2e",
  E2E_CLEANUP_ALLOWED_EMAILS: "dev@exemplo.com",
  EXTERNAL_DP_URL: `http://localhost:${mock.addr.port}`,
  EXTERNAL_DP_SERVICE_ROLE_KEY: "test-dp",
  WEBHOOK_HMAC_TESTE: HMAC_SECRET,
})) Deno.env.set(key, value);

type Handler = (req: Request) => Response | Promise<Response>;

const handlers = new Map<string, Handler>();

/** Importa a função capturando o handler (via `Deno.serve` ou export `handler`). */
async function load(fn: string): Promise<Handler> {
  // O módulo só executa na primeira importação: o handler fica guardado.
  const cached = handlers.get(fn);
  if (cached) return cached;
  const realServe = Deno.serve;
  let handler: Handler | undefined;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (h: Handler) => {
    handler = h;
    return {};
  };
  try {
    const mod = await import(`../${fn}/index.ts`);
    handler ??= mod.handler;
  } finally {
    Deno.serve = realServe;
  }
  assert(handler, `${fn} não registrou handler`);
  handlers.set(fn, handler);
  return handler;
}

const b64url = (value: string) => btoa(value).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
/** JWT com `aal2`, exigido pelas ações destrutivas. A assinatura é conferida pelo mock. */
const TOKEN = `${b64url('{"alg":"HS256"}')}.${b64url(`{"sub":"${UID}","aal":"aal2"}`)}.x`;

async function hmac(body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(HMAC_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function call(handler: Handler, body: string, version?: "1" | "2") {
  const res = await handler(
    new Request("http://edge.local/fn?slug=teste", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        "x-cron-secret": "test-cron",
        "x-e2e-cleanup-token": "test-e2e",
        "x-webhook-signature": await hmac(body),
        ...(version ? { "accept-version": version } : {}),
      },
      body,
    }),
  );
  return { res, body: await res.json() };
}

/** Falha de validação no formato único, apontando o campo. */
async function rejects(handler: Handler, payload: string, path: string, version?: "1" | "2") {
  const { res, body } = await call(handler, payload, version);
  const context = `${payload} → ${res.status} ${JSON.stringify(body)}`;
  assertEquals(res.status, 422, context);
  // Maiúsculas enquanto `_shared/zod-validate.ts` não migra para o formato de `contracts/errors.ts`.
  assertMatch(body.code, /^validation_failed$/i, context);
  assertEquals(typeof body.message, "string", context);
  const paths = body.fields.map((f: { path: string }) => f.path.replace("(root)", "$"));
  assert(paths.includes(path), `fields sem "${path}": ${context}`);
}

const test = (name: string, fn: (t: Deno.TestContext) => Promise<void>) =>
  // Os clientes Supabase criados pelas funções mantêm timers próprios.
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });

/** fn → campo que a v2 exige ou, sem obrigatório, um campo com tipo errado. */
const VERSIONED: Record<string, { v1: [string, string]; v2: [string, string] }> = {
  "bi-copilot": { v1: ['{"question":1}', "question"], v2: ["{}", "question"] },
  "block-ip-temporarily": { v1: ['{"ip":""}', "ip"], v2: ['{"ip":"10.0.0.1"}', "reason"] },
  "e2e-cleanup": { v1: ['{"email":""}', "email"], v2: ["{}", "confirm"] },
  "force-global-logout": { v1: ["{}", "confirm"], v2: ['{"confirm":"FORCE_LOGOUT_ALL"}', "idempotency_key"] },
  "kit-ai-builder": { v1: ['{"prompt":""}', "prompt"], v2: ['{"prompt":"kit completo"}', "idempotency_key"] },
  "market-intelligence-insights": { v1: ['{"days":"30"}', "days"], v2: ['{"zz":1}', "$"] },
  "ownership-audit": { v1: ['{"triggered_by":1}', "triggered_by"], v2: ["{}", "triggered_by"] },
  "ownership-repair": { v1: ['{"dry_run":"sim"}', "dry_run"], v2: ["{}", "idempotency_key"] },
  "send-transactional-email": { v1: ["{}", "recipient_email"], v2: ["{}", "idempotency_key"] },
  "simulation-orchestrator": { v1: ['{"count":"10"}', "count"], v2: ["{}", "targetFunctions"] },
  "step-up-verify": { v1: ["{}", "step"], v2: ['{"step":"request"}', "action"] },
  "sync-external-db": { v1: ["{}", "table"], v2: ['{"table":"products"}', "direction"] },
  "trends-insights": { v1: ['{"days":"30"}', "days"], v2: ["{}", "days"] },
  "webhook-dispatcher": { v1: ["{}", "event"], v2: ['{"mode":"dispatch"}', "event"] },
  "webhook-inbound": { v1: ["", ""], v2: ["{}", "event"] },
};

for (const [fn, cases] of Object.entries(VERSIONED)) {
  test(`contrato de erro (versionado): ${fn}`, async (t) => {
    const handler = await load(fn);
    // A v1 de `webhook-inbound` é `z.any()`: não há payload JSON que ela recuse.
    if (cases.v1[0]) await t.step("v1 recusa", () => rejects(handler, ...cases.v1, "1"));
    await t.step("v2 recusa", () => rejects(handler, ...cases.v2, "2"));
    await t.step("versão desconhecida → 406", async () => {
      const { res, body } = await call(handler, "{}", "9" as "1");
      assertEquals(res.status, 406, JSON.stringify(body));
      assertEquals(body.code, "unsupported_version");
    });
    await t.step("JSON quebrado → 400", async () => {
      const { res, body } = await call(handler, "{", "2");
      assertEquals(res.status, 400, JSON.stringify(body));
      assertEquals(body.code, "invalid_json");
    });
  });
}

/** Regras que o passo exige e o schema v1 deixa opcionais. */
const CONDITIONAL: Array<[fn: string, label: string, payload: string, path: string, legacy: string]> = [
  ["step-up-verify", "request sem action", '{"step":"request"}', "action", "action_required"],
  ["step-up-verify", "senha sem desafio", '{"step":"verify_password","password":"x"}', "challenge_id", "missing_fields"],
  ["step-up-verify", "otp vazio", '{"step":"verify_otp","challenge_id":"c","otp":""}', "otp", "missing_fields"],
  [
    "webhook-dispatcher",
    "teste sem test_webhook_id",
    '{"event":"quote.sent","test_mode":true}',
    "test_webhook_id",
    "test_webhook_id obrigatório em test_mode",
  ],
  [
    "e2e-cleanup",
    "prefixo fora do padrão",
    '{"email":"dev@exemplo.com","nameFilterPrefix":"tudo"}',
    "nameFilterPrefix",
    "nameFilterPrefix must be a canonical [E2E] prefix",
  ],
];

for (const [fn, label, payload, path, legacy] of CONDITIONAL) {
  test(`campo exigido pela regra: ${fn} (${label})`, async () => {
    const handler = await load(fn);
    await rejects(handler, payload, path, "1");
    assertEquals((await call(handler, payload, "1")).body.error, legacy);
  });
}

/** Funções sem versão de contrato que validam com `parseBodyWithSchema`. */
for (const [fn, payload, path] of [
  ["commemorative-dates", '{"action":""}', "action"],
  ["dp-colaboradores-bridge", '{"action":"apagar"}', "action"],
]) {
  test(`contrato de erro: ${fn}`, async (t) => {
    const handler = await load(fn);
    await t.step("payload inválido → 422", () => rejects(handler, payload, path));
    await t.step("corpo vazio → 400", async () => assertEquals((await call(handler, "")).res.status, 400));
    await t.step("JSON quebrado → 400", async () => assertEquals((await call(handler, "{")).res.status, 400));
  });
}

// `validate-access` exige um objeto JSON, mas tolera campo torto: o cliente falha aberto em
// qualquer erro, então recusar um `userAgent` longo desligaria a checagem de IP.
test("contrato de erro: validate-access", async (t) => {
  const handler = await load("validate-access");
  await t.step("corpo que não é objeto → 422", () => rejects(handler, "[]", "$"));
  await t.step("corpo vazio → 400", async () => assertEquals((await call(handler, "")).res.status, 400));
  await t.step("JSON quebrado → 400", async () => assertEquals((await call(handler, "{")).res.status, 400));
  await t.step("campo com tipo errado é ignorado", async () => {
    assertEquals((await call(handler, '{"ip":1}')).res.status, 200);
  });
});

const get = (handler: Handler, query: string) =>
  handler(new Request(`http://edge.local/fn${query}`, { headers: { Authorization: `Bearer ${TOKEN}` } }));

test("contrato de erro: rls-matrix-export (query)", async (t) => {
  const handler = await load("rls-matrix-export");
  await t.step("formato desconhecido ou vazio → 422", async () => {
    for (const query of ["?format=xml", "?format="]) {
      const res = await get(handler, query);
      const body = await res.json();
      assertEquals(res.status, 422, `${query} → ${JSON.stringify(body)}`);
      assertEquals(body.code, "validation_failed");
      assertEquals(body.error, "invalid_format");
      assertEquals(body.fields[0].path, "format");
    }
  });
  await t.step("csv, pdf e ausente → 200", async () => {
    for (const query of ["", "?format=csv", "?format=PDF"]) {
      const res = await get(handler, query);
      await res.text();
      assertEquals(res.status, 200, query);
    }
  });
});

// `health-check` é sonda pública de disponibilidade: parâmetro torto não pode virar 4xx,
// senão o monitor acusa queda que não existe.
test("health-check ignora query inválida", async () => {
  const handler = await load("health-check");
  const expected = (await get(handler, "")).status;
  for (const query of ["?fresh=", "?fresh=abc", "?zz=1"]) {
    const res = await get(handler, query);
    await res.text();
    assertEquals(res.status, expected, query);
    assert(res.status < 400 || res.status >= 500, `${query} → ${res.status}`);
  }
});
