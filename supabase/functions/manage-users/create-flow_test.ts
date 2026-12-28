import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

/** Criação de conta + papel contra o handler de verdade, com Auth e banco simulados. */
const CALLER = "11111111-1111-4111-8111-111111111111";
const NEW_USER = "22222222-2222-4222-8222-222222222222";

type Handler = (req: Request) => Promise<Response>;
let handler: Handler | undefined;
let callerRoles: string[] = [];
const writes: { method: string; path: string; query: string; body: unknown }[] = [];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function load(): Promise<Handler> {
  if (handler) return handler;
  Deno.env.set("SUPABASE_URL", "https://stub.supabase.co");
  Deno.env.set("SUPABASE_ANON_KEY", "anon");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service");
  Object.defineProperty(Deno, "serve", {
    configurable: true,
    value: (h: Handler) => {
      handler = h;
    },
  });
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (req.method !== "GET") {
      const body = await req.clone().json().catch(() => null);
      writes.push({ method: req.method, path: url.pathname, query: url.search, body });
    }
    if (url.pathname === "/auth/v1/user") {
      return json({ id: CALLER, aud: "authenticated", role: "authenticated" });
    }
    if (url.pathname === "/rest/v1/rpc/is_supervisor_or_above") return json(true);
    if (url.pathname === "/auth/v1/admin/users") return json({ id: NEW_USER });
    if (url.pathname === "/rest/v1/user_roles") {
      // A função confere pela linha devolvida se o papel foi mesmo gravado.
      return json(req.method === "GET" ? callerRoles.map((role) => ({ role })) : [{ user_id: NEW_USER }]);
    }
    return json([]);
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

async function create(roles: string[], role?: string) {
  const h = await load();
  callerRoles = roles;
  writes.length = 0;
  const response = await h(
    new Request("https://edge.test/manage-users", {
      method: "POST",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        email: "nova@exemplo.com",
        password: "senha-bem-longa",
        full_name: "Pessoa Nova",
        role,
      }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  ...options,
  name: "admin cria a conta e o papel pedido é aplicado só nela",
  fn: async () => {
    const result = await create(["admin"], "supervisor");
    assertEquals(result.status, 200);
    assertEquals(result.body.user_id, NEW_USER);
    const roleWrite = writes.find((w) => w.path === "/rest/v1/user_roles");
    assertEquals(roleWrite?.method, "PATCH");
    assertEquals(roleWrite?.query, `?user_id=eq.${NEW_USER}&select=user_id`);
    assertEquals(roleWrite?.body, { role: "supervisor" });
  },
});

Deno.test({
  ...options,
  name: "vendedor é o padrão: não regrava papel",
  fn: async () => {
    const result = await create(["admin"]);
    assertEquals(result.status, 200);
    assertEquals(writes.some((w) => w.path === "/rest/v1/user_roles"), false);
  },
});

Deno.test({
  ...options,
  name: "supervisor não cria conta nem papel",
  fn: async () => {
    const result = await create(["supervisor"], "supervisor");
    assertEquals(result.status, 403);
    assertEquals(writes.some((w) => w.path === "/auth/v1/admin/users"), false);
  },
});

Deno.test({
  ...options,
  name: "o cadastro não atribui o papel admin",
  fn: async () => {
    const result = await create(["admin"], "admin");
    assertEquals(result.status >= 400 && result.status < 500, true);
    assertEquals(writes.some((w) => w.path === "/auth/v1/admin/users"), false);
  },
});
