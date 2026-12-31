import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

/** Ações sobre contas contra o handler de verdade, com Auth e banco simulados. */
const CALLER = "11111111-1111-4111-8111-111111111111";
const ALVO = "22222222-2222-4222-8222-222222222222";

type Handler = (req: Request) => Response | Promise<Response>;
let handler: Handler | undefined;
let papelCaller = "";
let papelAlvo = "";
const escritas: { metodo: string; rota: string; corpo: Record<string, unknown> | null }[] = [];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const b64 = (v: unknown) => btoa(JSON.stringify(v)).replace(/=+$/, "");
const JWT = [b64({ alg: "HS256" }), b64({ sub: CALLER, exp: 4102444800 }), "x"].join(".");

async function carregar(): Promise<Handler> {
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
    const rota = new URL(req.url).pathname;
    if (rota === "/auth/v1/user") return json({ id: CALLER, aud: "authenticated", role: "authenticated" });
    if (rota === "/rest/v1/rpc/is_supervisor_or_above") {
      return json(["dev", "admin", "manager", "supervisor"].includes(papelCaller));
    }
    if (rota === "/rest/v1/rpc/is_admin") return json(["dev", "admin", "manager"].includes(papelCaller));
    if (rota === "/rest/v1/rpc/has_role") return json(papelCaller === "dev");
    if (req.method !== "GET" && !rota.startsWith("/rest/v1/rpc/")) {
      escritas.push({ metodo: req.method, rota, corpo: await req.clone().json().catch(() => null) });
    }
    if (rota.startsWith("/auth/v1/admin/users")) return json({ id: ALVO, email: "alvo@exemplo.com" });
    if (rota === "/rest/v1/user_roles") return json([{ role: papelAlvo }]);
    if (rota === "/rest/v1/profiles") {
      return json(req.method === "GET" ? { email: "alvo@exemplo.com" } : [{ user_id: ALVO }]);
    }
    return json([]);
  };
  await import("./index.ts");
  if (!handler) throw new Error("index.ts não registrou Deno.serve");
  return handler;
}

async function chamar(caller: string, alvo: string, corpo: Record<string, unknown>) {
  const h = await carregar();
  papelCaller = caller;
  papelAlvo = alvo;
  escritas.length = 0;
  const r = await h(
    new Request("https://edge.test/manage-users", {
      method: "POST",
      headers: { Authorization: `Bearer ${JWT}`, "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: ALVO, ...corpo }),
    }),
  );
  await r.text();
  return r.status;
}

const contaMexida = () => escritas.some((e) => !e.rota.endsWith("/admin_audit_log"));
const trilha = () => escritas.filter((e) => e.rota.endsWith("/admin_audit_log")).map((e) => e.corpo!);

const ACOES: Record<string, unknown>[] = [
  { action: "update_email", new_email: "novo@exemplo.com" },
  { action: "update_password", new_password: "senha-de-teste-123" },
  { action: "update_profile", email: "novo@exemplo.com" },
  { action: "delete" },
];
const semSobra = { sanitizeOps: false, sanitizeResources: false };

for (const acao of ACOES) {
  for (const alvo of ["admin", "manager"]) {
    Deno.test({
      ...semSobra,
      name: `supervisor não faz ${acao.action} em conta ${alvo}, e a tentativa fica registrada`,
      fn: async () => {
        assertEquals(await chamar("supervisor", alvo, acao), 403);
        assertEquals(contaMexida(), false);
        assertEquals(trilha().map((l) => [l.action, l.status]), [[`user.${acao.action}`, "denied"]]);
      },
    });
  }

  for (const [caller, alvo] of [["supervisor", "vendedor"], ["admin", "manager"], ["dev", "admin"]]) {
    Deno.test({
      ...semSobra,
      name: `${caller} faz ${acao.action} em conta ${alvo}, com registro sem senha nem e-mail`,
      fn: async () => {
        assertEquals(await chamar(caller, alvo, acao), 200);
        assertEquals(contaMexida(), true);
        const [linha, ...resto] = trilha();
        assertEquals(resto.length, 0);
        assertEquals([linha.action, linha.status, linha.user_id, linha.resource_id], [
          `user.${acao.action}`,
          "success",
          CALLER,
          ALVO,
        ]);
        assertEquals(/senha-de-teste|exemplo\.com/.test(JSON.stringify(linha)), false);
      },
    });
  }
}

Deno.test({
  ...semSobra,
  name: "supervisor não rebaixa administrador por promote_role",
  fn: async () => {
    const status = await chamar("supervisor", "admin", {
      action: "promote_role",
      new_role: "vendedor",
      caller_password: "senha-de-teste-123",
      reason: "motivo de teste suficiente",
    });
    assertEquals(status, 403);
    assertEquals(contaMexida(), false);
  },
});
