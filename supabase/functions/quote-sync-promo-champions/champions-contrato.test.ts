// Teste de contrato: o corpo que este edge envia passa no schema que o
// Promo Champions aplica no receive-quote-webhook (cópia fixada em
// champions-contrato.ts). Sem isso, uma mudança de um lado só aparecia em
// produção como 422 no clique do vendedor.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildChampionsQuote, type QuoteItemRow, type QuoteRowForChampions } from "./index.ts";
import { CHAMPIONS_QUOTE_SYNC_CONTRACT, CHAMPIONS_STATUS_ACEITOS } from "../tests/champions-quote-sync-contrato.ts";

const QUOTE_ID = "11111111-2222-3333-4444-555555555555";
const SELLER_ID = "00000000-0000-0000-0000-000000000001";

function quoteRow(over: Partial<QuoteRowForChampions> = {}): QuoteRowForChampions {
  return {
    id: QUOTE_ID,
    quote_number: "10008/26",
    client_id: "44444444-5555-6666-7777-888888888888",
    client_name: "ACME Ltda",
    client_email: "compras@acme.com.br",
    client_phone: null,
    client_cnpj: "12.345.678/0001-90",
    client_company: "ACME",
    seller_id: SELLER_ID,
    subtotal: "1234.50",
    discount_percent: null,
    discount_amount: "0",
    shipping_type: null,
    shipping_cost: null,
    notes: null,
    valid_until: null,
    created_at: "2026-12-13T10:00:00.000Z",
    total: "1234.50",
    ...over,
  };
}

function items(): QuoteItemRow[] {
  return [
    {
      id: "item-1",
      product_id: "22222222-3333-4444-5555-666666666666",
      product_name: "Caneca 300ml",
      product_sku: "CAN-300",
      quantity: 100,
      unit_price: "10",
      subtotal: "1100",
      color_name: "Branca",
      quote_item_personalizations: [{
        technique_id: "33333333-4444-5555-6666-777777777777",
        technique_name: "Silk 1 cor",
        location_name: "Frente",
        colors_count: 1,
        positions_count: 1,
        personalized_quantity: 100,
      }],
    },
    {
      id: "item-2",
      product_id: null,
      product_name: "Caneta metal",
      product_sku: null,
      quantity: "50",
      unit_price: 2.69,
      subtotal: null,
      color_name: null,
      quote_item_personalizations: null,
    },
  ];
}

/** Mesmo envelope que o handler monta (index.ts, bodyObj). */
function corpo(q: QuoteRowForChampions, its: QuoteItemRow[], sellerEmail: string | null = "vendedor@promobrindes.com.br") {
  const built = buildChampionsQuote(q, its);
  assert(built.ok, `orçamento deveria montar: ${JSON.stringify(built)}`);
  return {
    action: "create_or_update_quote",
    source: "gifts-store",
    timestamp: "2026-12-13T10:05:00.000Z",
    quote: { ...built.quote, seller_email: sellerEmail ?? undefined },
  };
}

function valida(body: unknown) {
  // JSON ida-e-volta: o Champions recebe texto, não o objeto (undefined some).
  const r = CHAMPIONS_QUOTE_SYNC_CONTRACT.safeParse(JSON.parse(JSON.stringify(body)));
  assert(r.success, `Champions recusaria: ${JSON.stringify(r.success ? null : r.error.issues)}`);
  return r.data;
}

Deno.test("contrato Champions: orçamento completo (gravação, item sem produto, numéricos em texto) é aceito", () => {
  const data = valida(corpo(quoteRow(), items()));
  assert((CHAMPIONS_STATUS_ACEITOS as readonly string[]).includes(data.quote.status));
  // Campos que o Champions usa e não pode perder na validação
  assertEquals(data.quote.id, QUOTE_ID);
  assertEquals(data.quote.seller_id, SELLER_ID);
  assertEquals(data.quote.seller_email, "vendedor@promobrindes.com.br");
  assertEquals(data.quote.items.length, 2);
  assertEquals((data.quote.items[0] as Record<string, unknown>).gifts_item_id, "item-1");
  const soma = data.quote.items.reduce((s, i) => s + (i.subtotal ?? 0), 0);
  assertEquals(Math.round(soma * 100) / 100, data.quote.total, "soma dos itens = total ([TOTAL_MISMATCH])");
});

Deno.test("contrato Champions: só telefone, e-mail inválido descartado — aceito", () => {
  valida(corpo(quoteRow({ client_email: "nao-e-email", client_phone: "+55 11 99999-0000" }), items()));
});

Deno.test("contrato Champions: frete FOB vira item e desconto/margem fecham no total — aceito", () => {
  const data = valida(corpo(
    quoteRow({ shipping_type: "fob_pre", shipping_cost: "80", total: "1300.00", discount_percent: "5", discount_amount: "64.98" }),
    items(),
  ));
  assert(data.quote.items.some((i) => i.product_name === "Frete"));
});

Deno.test("contrato Champions: sem e-mail do vendedor, sem número e sem datas — aceito", () => {
  valida(corpo(
    quoteRow({ quote_number: null, created_at: null, client_id: null, subtotal: null, discount_amount: null }),
    items(),
    null,
  ));
});
