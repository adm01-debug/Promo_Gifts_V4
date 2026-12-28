// Testes da autorização por ação da edge manage-users.
//
// Duas camadas:
//  1. decideManageUsersAccess (authz.ts), a regra pura;
//  2. o handler real (index.ts): Deno.serve e fetch são substituídos antes do import,
//     e o fetch responde como o GoTrue/PostgREST responderiam. Nenhuma rede, nenhum banco.
//
// Rodar: deno test --allow-env --allow-read --allow-net=deno.land,jsr.io,registry.npmjs.org \
//          --config supabase/functions/deno.json supabase/functions/manage-users/authz_test.ts

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decideManageUsersAccess, hasAdminRole } from "./authz.ts";

// ─── 1. Regra pura ──────────────────────────────────────────────────────────

Deno.test("hasAdminRole: dev, admin e manager são admin; supervisor e vendedor não", () => {
  assertEquals(hasAdminRole(["dev"]), true);
  assertEquals(hasAdminRole(["admin"]), true);
  assertEquals(hasAdminRole(["manager"]), true);
  assertEquals(hasAdminRole(["supervisor"]), false);
  assertEquals(hasAdminRole(["vendedor"]), false);
  assertEquals(hasAdminRole([]), false);
  assertEquals(hasAdminRole(null), false);
});

Deno.test("supervisor recusado em create e promote_role", () => {
  for (const action of ["create", "promote_role"]) {
    const d = decideManageUsersAccess({ action, callerRoles: ["supervisor"] });
    assertEquals(d.allowed, false, action);
  }
});

Deno.test("admin e dev aceitos em create e promote_role", () => {
  for (const roles of [["admin"], ["dev"], ["manager"]]) {
    for (const action of ["create", "promote_role"]) {
      assertEquals(decideManageUsersAccess({ action, callerRoles: roles }).allowed, true);
    }
  }
});

Deno.test("supervisor mantém edição/exclusão de conta não-admin (exceção explícita)", () => {
  for (const action of ["update_email", "update_password", "update_profile", "delete"]) {
    const d = decideManageUsersAccess({
      action,
      callerRoles: ["supervisor"],
      targetRoles: ["vendedor"],
    });
    assertEquals(d.allowed, true, action);
  }
});

Deno.test("supervisor recusado ao editar/excluir conta de admin (senha de admin = virar admin)", () => {
  for (const target of [["admin"], ["dev"], ["manager"]]) {
    for (const action of ["update_email", "update_password", "update_profile", "delete"]) {
      const d = decideManageUsersAccess({ action, callerRoles: ["supervisor"], targetRoles: target });
      assertEquals(d.allowed, false, `${action} em ${target[0]}`);
    }
  }
});

Deno.test("ação desconhecida ou nova cai em admin (default fechado)", () => {
  assertEquals(
    decideManageUsersAccess({ action: "revoke_sessions", callerRoles: ["supervisor"] }).allowed,
    false,
  );
  assertEquals(
    decideManageUsersAccess({ action: "qualquer_nova", callerRoles: ["supervisor"] }).allowed,
    false,
  );
});

// ─── 2. Handler real (index.ts) ─────────────────────────────────────────────

const SUPABASE_URL = "http://supabase.stub";
const CALLER_ID = "11111111-1111-4111-8111-111111111111";
const NEW_USER_ID = "22222222-2222-4222-8222-222222222222";

type Handler = (req: Request) => Promise<Response>;
let handler: Handler | null = null;
let callerRole = "supervisor";
let createUserCalls = 0;
let roleWrites: unknown[] = [];
let papelGravado = true;

async function loadHandler(): Promise<Handler> {
  if (handler) return handler;
  Deno.env.set("SUPABASE_URL", SUPABASE_URL);
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-stub");
  Deno.env.set("SUPABASE_ANON_KEY", "anon-stub");

  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (h: Handler) => {
    handler = h;
    return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
  };

  globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      });

    if (url.pathname === "/auth/v1/user") {
      return json({ id: CALLER_ID, email: "caller@ex.com", aud: "authenticated", role: "authenticated" });
    }
    if (url.pathname === "/rest/v1/rpc/is_supervisor_or_above") {
      return json(["dev", "supervisor", "admin", "manager"].includes(callerRole));
    }
    if (url.pathname === "/rest/v1/rpc/has_role") {
      const body = await req.json();
      return json(body._role === callerRole);
    }
    if (url.pathname === "/rest/v1/user_roles" && req.method === "GET") {
      const userFilter = url.searchParams.get("user_id");
      return json(userFilter === `eq.${CALLER_ID}` ? [{ role: callerRole }] : [{ role: "vendedor" }]);
    }
    if (url.pathname === "/rest/v1/user_roles") {
      roleWrites.push(await req.json());
      return json(papelGravado ? [{ user_id: NEW_USER_ID }] : []);
    }
    if (url.pathname === "/auth/v1/admin/users" && req.method === "POST") {
      createUserCalls++;
      return json({ id: NEW_USER_ID, email: "novo@ex.com", aud: "authenticated" });
    }
    return json({ error: `stub sem rota: ${req.method} ${url.pathname}` }, 500);
  };

  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

function createAdminRequest(): Request {
  return new Request("http://edge.local/manage-users", {
    method: "POST",
    headers: {
      Authorization: "Bearer caller-jwt",
      "Content-Type": "application/json",
      Origin: "https://www.promogifts.com.br",
    },
    body: JSON.stringify({
      action: "create",
      email: "novo@ex.com",
      password: "Senha-forte-123",
      full_name: "Conta Nova",
      role: "supervisor",
    }),
  });
}

Deno.test({
  name: "handler: supervisor recebe 403 ao criar conta e nada é criado",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const h = await loadHandler();
    callerRole = "supervisor";
    createUserCalls = 0;
    roleWrites = [];
    const res = await h(createAdminRequest());
    const body = await res.json();
    assertEquals(res.status, 403);
    assertEquals(body.error, "Apenas administradores podem criar contas ou alterar papéis");
    assertEquals(createUserCalls, 0);
    assertEquals(roleWrites.length, 0);
  },
});

Deno.test({
  name: "handler: admin cria conta de supervisor (200) e o papel é gravado",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const h = await loadHandler();
    callerRole = "admin";
    createUserCalls = 0;
    roleWrites = [];
    const res = await h(createAdminRequest());
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body, { success: true, user_id: NEW_USER_ID });
    assertEquals(createUserCalls, 1);
    assertEquals(roleWrites, [{ role: "supervisor" }]);
  },
});

Deno.test({
  name: "handler: papel que não foi gravado não vira sucesso",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const h = await loadHandler();
    callerRole = "admin";
    papelGravado = false;
    try {
      const res = await h(createAdminRequest());
      const body = await res.json();
      assertEquals(res.status, 502);
      assertEquals(body.success, undefined);
      assertEquals(body.user_id, NEW_USER_ID);
    } finally {
      papelGravado = true;
    }
  },
});

Deno.test({
  name: "handler: vendedor continua barrado na entrada (403)",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const h = await loadHandler();
    callerRole = "vendedor";
    createUserCalls = 0;
    const res = await h(createAdminRequest());
    await res.body?.cancel();
    assertEquals(res.status, 403);
    assertEquals(createUserCalls, 0);
  },
});
