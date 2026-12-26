/**
 * Contrato de erro dos endpoints de login/acesso, contra os handlers REAIS e o
 * Zod de produção. Só o Supabase é simulado (servidor HTTP local).
 *
 * Rodar:
 *   deno test --no-lock --node-modules-dir=none --allow-env --allow-net --allow-read supabase/functions/tests/auth-contract_test.ts
 */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const UID = "11111111-1111-4111-8111-111111111111";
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
  if (pathname === "/rest/v1/rpc/is_supervisor_or_above") return json(true);
  if (pathname === "/rest/v1/user_roles") return json([{ role: "dev" }]);
  return json([]);
});

Deno.env.set("SUPABASE_URL", `http://localhost:${mock.addr.port}`);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service");
Deno.env.set("SUPABASE_ANON_KEY", "test-anon");

type Handler = (req: Request) => Response | Promise<Response>;

/** Importa a função capturando o handler que ela passaria ao `Deno.serve`. */
async function load(fn: string): Promise<Handler> {
  const realServe = Deno.serve;
  let handler: Handler | undefined;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (h: Handler) => {
    handler = h;
    return {};
  };
  try {
    await import(`../${fn}/index.ts`);
  } finally {
    Deno.serve = realServe;
  }
  assert(handler, `${fn} não registrou handler`);
  return handler;
}

interface Case {
  name: string;
  body: string;
  status: 400 | 422;
  code: string;
  path?: string;
  /** Chaves antigas que o cliente lê, com o valor exato. */
  legacy?: Record<string, unknown>;
  message?: string;
}

const invalid = (name: string, body: string, path: string, extra: Partial<Case> = {}): Case => ({
  name,
  body,
  path,
  status: 422,
  code: "validation_failed",
  ...extra,
});

interface Suite {
  /** Legado de todo erro de corpo/schema desta função. */
  legacy: (c: Case) => Record<string, unknown>;
  message?: string;
  /** Requisição válida: precisa passar da validação. */
  valid: string;
  cases: Case[];
}

const CASES: Record<string, Suite> = {
  "check-login": {
    legacy: () => ({ error: "invalid_email" }),
    valid: '{"email":"a@b.co"}',
    cases: [
      invalid("e-mail ausente", "{}", "email"),
      invalid("e-mail vazio", '{"email":""}', "email"),
      invalid("e-mail numérico", '{"email":1}', "email"),
      invalid("e-mail sem domínio", '{"email":"a@b"}', "email"),
      invalid("turnstile_token numérico", '{"email":"a@b.co","turnstile_token":1}', "turnstile_token"),
      invalid("raiz array", "[]", "$"),
    ],
  },
  "verify-2fa-token": {
    legacy: (c) => ({
      success: false,
      error: c.status === 422 ? "Dados invalidos" : "Body JSON invalido",
    }),
    valid: '{"action":"verify","token":"123456"}',
    cases: [
      invalid("action ausente", "{}", "action"),
      invalid("action vazia", '{"action":""}', "action"),
      invalid("token numérico", '{"action":"verify","token":123456}', "token"),
      invalid("target_user_id não-UUID", '{"action":"disable","target_user_id":"x"}', "target_user_id"),
      invalid("raiz string", '"oi"', "$"),
    ],
  },
  "log-login-attempt": {
    legacy: (c) => {
      if (c.code === "missing_body") return { error: "Empty request body" };
      if (c.code === "invalid_json") return { error: "Invalid JSON body" };
      return {};
    },
    valid: '{"email":"a@b.co","success":true}',
    cases: [
      invalid("success ausente", '{"email":"a@b.co"}', "success", { legacy: { error: { success: ["Required"] } } }),
      invalid("success como texto", '{"email":"a@b.co","success":"true"}', "success", {
        legacy: { error: { success: ["Expected boolean, received string"] } },
      }),
      invalid("e-mail vazio", '{"email":"","success":true}', "email", {
        legacy: { error: { email: ["Invalid email"] } },
      }),
    ],
  },
  "manage-users": {
    legacy: () => ({ error: "Dados inválidos" }),
    message: "Dados inválidos",
    valid: `{"action":"delete","user_id":"${UID}"}`,
    cases: [
      invalid("action ausente", "{}", "action"),
      invalid("user_id ausente", '{"action":"delete"}', "user_id", {
        legacy: { error: "Dados inválidos", details: { user_id: ["Required"] } },
      }),
      invalid("user_id numérico", '{"action":"delete","user_id":1}', "user_id"),
      invalid("senha vazia", `{"action":"update_password","user_id":"${UID}","new_password":""}`, "new_password"),
    ],
  },
  "secrets-manager": {
    legacy: () => ({ error: "Payload inválido" }),
    message: "Payload inválido",
    valid: '{"action":"list"}',
    cases: [
      invalid("action ausente", "{}", "action", {
        legacy: { error: "Payload inválido", details: { formErrors: [], fieldErrors: { action: ["Required"] } } },
      }),
      invalid("names como texto", '{"action":"list","names":"x"}', "names"),
      invalid("set sem name", '{"action":"set","value":"abcdef"}', "name", {
        legacy: { ok: false, error: { code: "not_whitelisted", message: "Nome de secret não permitido" } },
        message: "Nome de secret não permitido",
      }),
      ...["set", "rotate"].map((action) =>
        invalid(`${action} com valor curto`, `{"action":"${action}","name":"N8N_API_KEY","value":"ab"}`, "value", {
          legacy: { ok: false, error: { code: "invalid_value", message: "Valor inválido (mínimo 4 caracteres)" } },
          message: "Valor inválido (mínimo 4 caracteres)",
        })
      ),
      invalid("delete sem name", '{"action":"delete"}', "name", {
        legacy: { error: "Nome de secret não permitido" },
        message: "Nome de secret não permitido",
      }),
    ],
  },
};

const ROOT_ERRORS: Case[] = [
  { name: "corpo vazio", body: "", status: 400, code: "missing_body" },
  { name: "JSON quebrado", body: "{", status: 400, code: "invalid_json" },
];

const call = (handler: Handler, body: string) =>
  handler(
    new Request("http://edge.local/fn", {
      method: "POST",
      headers: { Authorization: "Bearer t", "Content-Type": "application/json" },
      body,
    }),
  );

for (const [fn, suite] of Object.entries(CASES)) {
  Deno.test({
    name: `contrato de erro: ${fn}`,
    // Os clientes Supabase criados pelas funções mantêm timers próprios.
    sanitizeOps: false,
    sanitizeResources: false,
    fn: async (t) => {
      const handler = await load(fn);
      await t.step("requisição válida passa da validação", async () => {
        const res = await call(handler, suite.valid);
        const body = await res.json();
        assert(res.status !== 422, JSON.stringify(body));
        assert(!["validation_failed", "missing_body", "invalid_json"].includes(body.code), JSON.stringify(body));
      });
      for (const c of [...ROOT_ERRORS, ...suite.cases]) {
        await t.step(c.name, async () => {
          const res = await call(handler, c.body);
          const body = await res.json();
          assertEquals(res.status, c.status, JSON.stringify(body));
          assertEquals(body.code, c.code);
          assert(Array.isArray(body.fields));
          const message = c.message ?? (c.status === 422 ? suite.message : undefined);
          if (message) assertEquals(body.message, message);
          else assertEquals(typeof body.message, "string");
          for (const [key, value] of Object.entries(c.legacy ?? suite.legacy(c))) {
            assertEquals(body[key], value, `chave antiga "${key}" mudou`);
          }
          if (c.path) {
            const paths = body.fields.map((f: { path: string }) => f.path);
            assert(paths.includes(c.path), `fields sem "${c.path}": ${paths}`);
          }
        });
      }
    },
  });
}
