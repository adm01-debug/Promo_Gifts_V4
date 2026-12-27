import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SEGREDO = "segredo-do-cron-de-teste-com-32-letras";
Deno.env.set("SUPABASE_URL", "https://teste.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-de-servico-de-teste");
Deno.env.set("QUOTE_SYNC_API_KEY", "chave-de-envio-de-teste-com-32-letras");
const { handler, montarAviso } = await import("./index.ts");

const A = { quote_id: "11111111-1111-4111-8111-111111111111", itens: ["i1", "i2"], event_at: "2026-12-27T20:00:00Z", faltam: 0 };
const B = { ...A, quote_id: "22222222-2222-4222-8222-222222222222", itens: ["i3"] };

function mundo(fila: unknown[], champions: (corpo: { quote_id: string }) => Response) {
  const original = globalThis.fetch;
  const registros: Record<string, unknown>[] = [];
  const avisos: { corpo: Record<string, unknown>; chave: string | null }[] = [];
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { "content-type": "application/json" } });
  // deno-lint-ignore require-await
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rpc/get_edge_function_secret")) return json(SEGREDO);
    if (url.includes("/rpc/fn_confirmacoes_a_enviar")) return json(fila);
    if (url.includes("/rpc/fn_confirmacao_registrar")) {
      registros.push(JSON.parse(String(init?.body)));
      return json(null);
    }
    if (url.includes("/functions/v1/receive-quote-webhook")) {
      const corpo = JSON.parse(String(init?.body));
      avisos.push({ corpo, chave: new Headers(init?.headers).get("x-api-key") });
      return champions(corpo);
    }
    return json([]);
  }) as typeof fetch;
  return { registros, avisos, volta: () => (globalThis.fetch = original) };
}
const chama = (segredo = SEGREDO) =>
  handler(new Request("https://x/champions-confirmar-itens", { method: "POST", headers: { "x-cron-secret": segredo } }));
const opts = { sanitizeOps: false, sanitizeResources: false };

Deno.test("o aviso segue o contrato e não leva preço nem custo", () => {
  assertEquals(montarAviso(A), {
    action: "confirm_quote_items",
    source: "gifts-store",
    timestamp: A.event_at,
    quote_id: A.quote_id,
    event_at: A.event_at,
    itens: [
      { gifts_item_id: "i1", valor_situacao: "confirmado" },
      { gifts_item_id: "i2", valor_situacao: "confirmado" },
    ],
  });
});

Deno.test({ name: "um aceito e um recusado: registra cada um; o recusado volta para a fila", ...opts, fn: async () => {
  const m = mundo([A, B], (c) => c.quote_id === A.quote_id ? new Response("{}") : new Response("fora do contrato", { status: 422 }));
  try {
    const r = await chama();
    assertEquals([r.status, (await r.json()).falhas], [200, 1]);
    assertEquals(m.avisos.map((a) => a.chave), Array(2).fill("chave-de-envio-de-teste-com-32-letras"));
    assertEquals(m.registros, [
      { p_quote_id: A.quote_id, p_itens: A.itens, p_erro: null },
      { p_quote_id: B.quote_id, p_itens: B.itens, p_erro: "http_422 fora do contrato" },
    ]);
  } finally { m.volta(); }
} });

Deno.test({ name: "200 com mais itens a confirmar do que faltam aqui: não é aceite", ...opts, fn: async () => {
  const m = mundo([A, { ...B, faltam: 1 }], () => new Response(JSON.stringify({ itens_a_confirmar: 1, pedido_criado: false })));
  try {
    assertEquals((await (await chama()).json()).falhas, 1);
    assertEquals(m.registros.map((r) => r.p_erro), ["champions_espera_1_e_aqui_faltam_0", null]);
  } finally { m.volta(); }
} });

Deno.test({ name: "Champions fora do ar: responde falha e registra o motivo", ...opts, fn: async () => {
  const m = mundo([A], () => { throw new TypeError("sem rede"); });
  try {
    assertEquals((await chama()).status, 502);
    assertEquals(m.registros[0].p_erro, "sem rede");
  } finally { m.volta(); }
} });

Deno.test({ name: "fila vazia não chama o Champions; senha errada é recusada", ...opts, fn: async () => {
  const m = mundo([], () => new Response("{}"));
  try {
    assertEquals((await chama()).status, 200);
    assertEquals((await chama("outra-senha-qualquer-de-teste-32-letr")).status, 401);
    assertEquals(m.avisos.length, 0);
  } finally { m.volta(); }
} });
