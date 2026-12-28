import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cabecalhosAssinados } from "../_shared/promo-tarefas/assinatura.ts";

const SEGREDO = "segredo-entre-sistemas-de-teste-32-letras";
Deno.env.set("SUPABASE_URL", "https://teste.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-de-servico-de-teste");
const DA_LOGGI = "segredo-da-loggi-de-teste-com-32-letras-ok";
Deno.env.set("PROMO_EVENTOS_DE_SUPPLY", JSON.stringify({ ativa: SEGREDO }));
Deno.env.set("PROMO_EVENTOS_WEBHOOK_SECRETS", DA_LOGGI);
const { handler } = await import("./index.ts");

const PEDIDO = {
  gifts_item_id: "11111111-1111-4111-8111-111111111111",
  revisao: 1,
  foto_ref: "22222222-2222-4222-8222-222222222222",
  dp_colaborador_id: "33333333-3333-4333-8333-333333333333",
};

function mundo(caminho: string | null) {
  const original = globalThis.fetch;
  const chamadas: string[] = [];
  const responde = (b: unknown) => new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } });
  // deno-lint-ignore require-await
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    chamadas.push(new URL(url).pathname);
    if (url.includes("/rpc/fn_cotacao_foto")) return responde(caminho);
    return responde({ signedURL: "/object/sign/cotacoes-de-item/x?token=t" });
  }) as typeof fetch;
  return { chamadas, volta: () => (globalThis.fetch = original) };
}
async function chama(corpo: unknown, segredo = SEGREDO) {
  const body = JSON.stringify(corpo);
  return await handler(new Request("https://x/cotacao-foto", { method: "POST", headers: await cabecalhosAssinados(segredo, body), body }));
}
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ name: "foto do pedido: devolve endereço curto", ...opts, fn: async () => {
  const m = mundo("u1/a.jpg");
  try {
    const r = await chama(PEDIDO);
    const corpo = await r.json();
    assertEquals(r.status, 200);
    assertEquals(corpo.url, "https://teste.supabase.co/storage/v1/object/sign/cotacoes-de-item/x?token=t");
    assertEquals(Math.round((Date.parse(corpo.expira_em) - Date.now()) / 1000), 120);
  } finally { m.volta(); }
} });

Deno.test({ name: "foto de outro pedido: 404, sem tocar no depósito", ...opts, fn: async () => {
  const m = mundo(null);
  try {
    assertEquals((await chama(PEDIDO)).status, 404);
    assertEquals(m.chamadas, ["/rest/v1/rpc/fn_cotacao_foto"]);
  } finally { m.volta(); }
} });

Deno.test({ name: "assinatura errada ou pedido incompleto: recusa antes do banco", ...opts, fn: async () => {
  const m = mundo("u1/a.jpg");
  try {
    assertEquals((await chama(PEDIDO, "outra-chave-qualquer-de-teste-32-letras")).status, 401);
    assertEquals((await chama(PEDIDO, DA_LOGGI)).status, 401, "a chave de outro sistema não abre foto");
    assertEquals((await chama({ ...PEDIDO, foto_ref: "../a.jpg" })).status, 400);
    assertEquals((await chama({ ...PEDIDO, dp_colaborador_id: undefined })).status, 400);
    assertEquals(m.chamadas, []);
  } finally { m.volta(); }
} });
