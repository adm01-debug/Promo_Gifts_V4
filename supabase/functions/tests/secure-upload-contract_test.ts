// Contrato de erro da `secure-upload`, que recebe multipart e por isso não cabe
// no roteiro JSON de contract-envelope_test.ts. Exercita o handler REAL.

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

const auditoria: Json[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = new Request(input, init);
  const { pathname } = new URL(req.url);
  const corpo = await req.text();
  const json = (v: unknown) => new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } });
  if (pathname.startsWith("/auth/v1/user")) return json({ id: UUID, aud: "authenticated", role: "authenticated" });
  if (pathname.endsWith("/file_scan_logs")) auditoria.push(JSON.parse(corpo));
  return json([]);
}) as typeof fetch;

for (const nivel of ["log", "info", "warn", "error", "debug"] as const) console[nivel] = () => {};

let handler!: (req: Request) => Promise<Response>;
(Deno as unknown as { serve: unknown }).serve = (h: typeof handler) => {
  handler = h;
};
await import("../secure-upload/index.ts");

async function enviar(campos: Record<string, string | File>) {
  const body = new FormData();
  for (const [nome, valor] of Object.entries(campos)) body.append(nome, valor);
  auditoria.length = 0;
  const r = await handler(
    new Request("https://fake-project.supabase.co/functions/v1/secure-upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${JWT}` },
      body,
    }),
  );
  return { status: r.status, codigo: r.headers.get("x-error-code"), json: await r.json() as Json };
}

const png = (bytes: number[]) => new File([new Uint8Array(bytes)], "logo.png", { type: "image/png" });
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const RECUSAS: [string, Record<string, string | File>, string, string][] = [
  ["arquivo ausente", { folder: "artwork" }, "file", "Arquivo obrigatório"],
  ["arquivo com tipo errado (texto)", { file: "logo.png" }, "file", "Arquivo obrigatório"],
  ["arquivo vazio", { file: png([]) }, "file", "Arquivo vazio"],
  ["pasta com ../", { file: png(PNG), folder: "../outro" }, "folder", "Pasta de destino inválida"],
  ["pasta com tipo errado (arquivo)", { file: png(PNG), folder: png(PNG) }, "folder", "Pasta de destino inválida"],
];

const opcoes = { sanitizeOps: false, sanitizeResources: false };

for (const [caso, campos, campo, mensagem] of RECUSAS) {
  Deno.test({
    name: `secure-upload: ${caso} sai no formato único`,
    ...opcoes,
    fn: async () => {
      const r = await enviar(campos);
      assertEquals([r.status, r.codigo, r.json.code], [422, "validation_failed", "validation_failed"]);
      assertEquals((r.json.fields as Json[]).map((f) => [f.path, f.message]), [[campo, mensagem]]);
      assert(typeof r.json.message === "string" && r.json.request_id);
      assertEquals(r.json.error, mensagem); // formato antigo
      assertEquals((auditoria[0].scan_response as Json).status_code, 422);
    },
  });
}

Deno.test({
  name: "secure-upload: arquivo válido passa pelo contrato",
  ...opcoes,
  fn: async () => {
    // A conferência é local: sem chave de antivírus o arquivo passivo é guardado.
    const r = await enviar({ file: png(PNG), folder: "artwork" });
    assertEquals(r.status, 200);
    assert(typeof r.json.url === "string" && r.json.url.length > 0);
    assertEquals((auditoria[0].scan_provider as string), "conferencia-de-arquivo");
  },
});
