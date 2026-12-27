import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { juntarLinhas, linhasDaPagina } from "./texto.ts";

Deno.env.set("SUPABASE_URL", "https://teste.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-de-servico-de-teste");
const { handler, lerFicha } = await import("./index.ts");

Deno.test("junta a medida quebrada e a gravação ao seu título", () => {
  assertEquals(
    juntarLinhas([
      "Medidas Faca Chef 7 pol. (A x L x E) :  31,7",
      "cm x 3,5 cm x 1,5 cm",
      "Medidas Aproximadas para Gravação Faca",
      "Chef 7 pol. (A x L):  2,5 cm x 1 cm",
      "Caixa do Kit (A x L x P):  22,5 cm x 20 cm x",
      "3,1 cm",
      "Caderno (A x L x P):  21 cm x 15 cm x 2,1 cm",
      "",
      "Caneta (A x L):  13,8 cm x 1,5 cm",
    ].join("\n")).split("\n"),
    [
      "Medidas Faca Chef 7 pol. (A x L x E) : 31,7 cm x 3,5 cm x 1,5 cm",
      "Medidas Aproximadas para Gravação Faca Chef 7 pol. (A x L): 2,5 cm x 1 cm",
      "Caixa do Kit (A x L x P): 22,5 cm x 20 cm x 3,1 cm",
      "Caderno (A x L x P): 21 cm x 15 cm x 2,1 cm",
      "Caneta (A x L): 13,8 cm x 1,5 cm",
    ],
  );
});

Deno.test("descrição no meio da medida, comentário no meio e peça que começa com X", () => {
  assertEquals(
    juntarLinhas([
      "Medidas Faca de Pão (C x L x E):  29,9",
      "Descrição:  Kit churrasco de 6 peças.",
      "Acompanha embalagem de papelão.",
      "cm x 3,9 cm x 2 cm",
      "Alça (C x L x E):  19,3 cm",
      "(ponta a ponta) x 1,1 cm x 0,1 cm",
      "Base (A x L x E):  16,4 cm x 9 cm",
      "x 1,6 cm",
      "Xícara (A x L):  5 cm x 7,5 cm",
    ].join("\n")).split("\n"),
    [
      "Medidas Faca de Pão (C x L x E): 29,9 cm x 3,9 cm x 2 cm",
      "Descrição: Kit churrasco de 6 peças.",
      "Acompanha embalagem de papelão.",
      "Alça (C x L x E): 19,3 cm x 1,1 cm x 0,1 cm",
      "Base (A x L x E): 16,4 cm x 9 cm x 1,6 cm",
      "Xícara (A x L): 5 cm x 7,5 cm",
    ],
  );
});

Deno.test("resto de medida sem dono não vira peça", () => {
  assertEquals(juntarLinhas("Acompanha embalagem.\ncm x 3,9 cm x 2 cm"), "Acompanha embalagem.");
});

Deno.test("itens na mesma altura formam uma linha", () => {
  const em = (str: string, y: number) => ({ str, transform: [1, 0, 0, 1, 0, y] });
  assertEquals(linhasDaPagina([em("Caneta", 700), em("(A x L):", 701), em("13 cm", 680)]), "Caneta (A x L):\n13 cm");
});

Deno.test("só lê do site da XBZ", async () => {
  for (const url of ["https://outro.com.br/a.pdf", "http://www.xbzbrindes.com.br/a", "https://www.xbzbrindes.com.br.golpe.com/a"]) {
    await assertRejects(() => lerFicha(url), Error, "endereco_fora_da_xbz");
  }
});

const SEGREDO = "segredo-do-cron-de-teste-com-32-letras";
function banco(fila: { product_sku: string; url: string }[], ficha: () => Response) {
  const original = globalThis.fetch;
  const registros: unknown[] = [];
  const falhas: unknown[] = [];
  const modos: unknown[] = [];
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } });
  // deno-lint-ignore require-await
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rpc/get_edge_function_secret")) return json(SEGREDO);
    if (url.includes("/rpc/fn_xbz_fichas_a_ler")) return json(fila);
    if (url.includes("/rpc/fn_xbz_ficha_registrar")) {
      registros.push(JSON.parse(String(init?.body)));
      return json(3);
    }
    if (url.includes("/rpc/fn_xbz_ficha_falhou")) {
      falhas.push(JSON.parse(String(init?.body)));
      return json(null);
    }
    modos.push(init?.redirect);
    return ficha();
  }) as typeof fetch;
  return { registros, falhas, modos, volta: () => (globalThis.fetch = original) };
}
const chama = (segredo = SEGREDO) =>
  handler(new Request("https://x/xbz-ficha-pdf", { method: "POST", headers: { "x-cron-secret": segredo } }));
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test({ name: "página de erro no lugar do PDF: não registra e responde falha", ...opts, fn: async () => {
  const b = banco([{ product_sku: "1", url: "https://www.xbzbrindes.com.br/getPdfProduto/1" }], () => new Response("<html>"));
  try {
    const r = await chama();
    assertEquals(r.status, 502);
    assertEquals((await r.json()).falhas, [{ sku: "1", motivo: "nao_e_pdf" }]);
    assertEquals(b.falhas, [{ p_sku: "1", p_erro: "nao_e_pdf" }], "vai para o fim da fila");
    assertEquals(b.modos, ["error"], "desvio para outro site não é seguido");
    assertEquals(b.registros.length, 0);
  } finally { b.volta(); }
} });

Deno.test({ name: "fila vazia: certo, sem ler nada", ...opts, fn: async () => {
  const b = banco([], () => { throw new Error("não devia ler"); });
  try {
    const r = await chama();
    assertEquals(r.status, 200);
    assertEquals(await r.json(), { ok: true, lidas: 0, pecas: 0, falhas: [] });
  } finally { b.volta(); }
} });

Deno.test({ name: "senha errada: recusa", ...opts, fn: async () => {
  const b = banco([], () => new Response());
  try { assertEquals((await chama("outra-senha-qualquer-de-teste-32-letr")).status, 401); } finally { b.volta(); }
} });

Deno.test({ name: "arquivo grande demais: para de baixar no limite", ...opts, fn: async () => {
  let enviados = 0;
  const infinito = () =>
    new Response(new ReadableStream({ pull(c) { enviados++; c.enqueue(new Uint8Array(1024 * 1024)); } }));
  const b = banco([], infinito);
  try {
    await assertRejects(() => lerFicha("https://www.xbzbrindes.com.br/getPdfProduto/1"), Error, "pdf_grande");
    assertEquals(enviados < 15, true, `baixou ${enviados} MB`);
  } finally { b.volta(); }
} });
