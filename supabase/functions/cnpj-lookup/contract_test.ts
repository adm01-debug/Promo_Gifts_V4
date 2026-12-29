// Contrato de entrada da `cnpj-lookup`: sem token não passa; com token válido e
// CNPJ malformado, recusa na validação ANTES de chamar a CNPJÁ. Exercita o
// handler REAL (antes, o teste batia na rede e falhava sem servidor no ar).

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

type Json = Record<string, unknown>;

const UUID = "11111111-1111-4111-8111-111111111111";
Deno.env.set("SUPABASE_URL", "https://fake-project.supabase.co");
Deno.env.set("SUPABASE_ANON_KEY", "anon-de-teste");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-de-teste");

const b64url = (v: unknown) => btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const JWT = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({ sub: UUID, aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 }),
  "assinatura",
].join(".");

const chamadasExternas: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init);
  const { hostname } = new URL(req.url);
  if (hostname !== "fake-project.supabase.co") chamadasExternas.push(req.url);
  const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
  if (req.url.includes("/auth/v1/user")) return json({ id: UUID, aud: "authenticated", role: "authenticated" });
  return json([]);
}) as typeof fetch;

for (const nivel of ["log", "info", "warn", "error", "debug"] as const) console[nivel] = () => {};

let handler!: (req: Request) => Promise<Response>;
(Deno as unknown as { serve: unknown }).serve = (h: typeof handler) => {
  handler = h;
};
await import("./index.ts");

async function chamar(body: unknown, token?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  chamadasExternas.length = 0;
  const r = await handler(
    new Request("https://fake-project.supabase.co/functions/v1/cnpj-lookup", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  return { status: r.status, json: await r.json() as Json };
}

const opcoes = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  name: "[cnpj-lookup] sem token responde 401 e não consulta a CNPJÁ",
  ...opcoes,
  fn: async () => {
    const r = await chamar({ cnpj: "12345678000195" });
    assertEquals(r.status, 401);
    assertEquals(chamadasExternas.length, 0);
  },
});

Deno.test({
  name: "[cnpj-lookup] CNPJ malformado é recusado na validação",
  ...opcoes,
  fn: async () => {
    const r = await chamar({ cnpj: "123" }, JWT);
    // 422 = validation_failed do contrato único; 400 seria o formato antigo.
    assertEquals(r.status, 422, JSON.stringify(r.json));
    assert(JSON.stringify(r.json).includes("14 caracteres"), JSON.stringify(r.json));
    assertEquals(chamadasExternas.length, 0);
  },
});
