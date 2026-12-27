// Função que grava com a chave do servidor confere o segundo fator de quem chamou antes de gravar.
// Handlers REAIS, com `Deno.serve` capturado e a rede trocada por respostas de teste.
//
// Rodar: deno test -A --no-check --config supabase/functions/deno.json supabase/functions/tests/segundo-fator_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const ALVO = "22222222-2222-4222-8222-222222222222";
Deno.env.set("SUPABASE_URL", "https://teste.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "chave-publica");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-do-servidor");

let fator: "ok" | "falta" | "erro" = "ok";
let gravou: string[] = [];
const responde = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

globalThis.fetch = ((entrada: Request | URL | string, init?: RequestInit) => {
  const url = String(entrada instanceof Request ? entrada.url : entrada);
  const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : "GET")).toUpperCase();
  if (url.includes("/auth/v1/user")) return Promise.resolve(responde({ id: ID, aud: "authenticated", email: "a@b.c" }));
  if (url.includes("/rpc/require_mfa_for_role")) {
    return Promise.resolve(fator === "erro" ? responde({ message: "fora do ar" }, 503) : responde(fator === "ok"));
  }
  if (url.includes("/rpc/")) return Promise.resolve(responde(true));
  if (url.includes("/user_roles") && metodo === "GET") return Promise.resolve(responde([{ role: "dev" }]));
  if (metodo !== "GET" && !url.includes("admin_audit_log")) gravou.push(`${metodo} ${new URL(url).pathname}`);
  return Promise.resolve(responde([]));
}) as typeof fetch;

async function handler(funcao: string): Promise<(r: Request) => Response | Promise<Response>> {
  const original = Deno.serve;
  let h: ((r: Request) => Response | Promise<Response>) | undefined;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (f: typeof h) => { h = f; return {}; };
  await import(`../${funcao}/index.ts`);
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = original;
  return h!;
}
const pedido = (corpo: unknown) =>
  new Request("https://teste.supabase.co/functions/v1/x", {
    method: "POST",
    headers: { Authorization: "Bearer sessao", "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });

const CASOS: [string, unknown][] = [
  ["manage-users", { action: "update_profile", user_id: ALVO, full_name: "Novo Nome" }],
  ["secrets-manager", { action: "set", name: "CHAVE_DE_TESTE", value: "valor-de-teste-123456" }],
];

for (const [funcao, corpo] of CASOS) {
  const h = await handler(funcao);
  Deno.test({
    name: `${funcao}: sem o segundo fator, recusa e não grava`,
    sanitizeOps: false,
    sanitizeResources: false,
    fn: async () => {
      for (const [estado, status] of [["falta", 403], ["erro", 500]] as const) {
        fator = estado;
        gravou = [];
        const r = await h(pedido(corpo));
        await r.text();
        assertEquals([r.status, gravou], [status, []], `${funcao}/${estado}`);
      }
    },
  });
  Deno.test({
    name: `${funcao}: com o segundo fator em dia, segue adiante`,
    sanitizeOps: false,
    sanitizeResources: false,
    fn: async () => {
      fator = "ok";
      const r = await h(pedido(corpo));
      const t = await r.text();
      assertEquals(t.includes("segundo fator"), false, t);
    },
  });
}
