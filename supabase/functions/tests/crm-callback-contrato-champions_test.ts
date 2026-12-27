// Contrato Champions -> Gifts do callback de status do orçamento (evento 8 da
// malha, `orcamento.aprovado`).
//
// Os corpos abaixo são a saída REAL do trigger `public.enqueue_v4_callback()`
// do Promo_Champions_V2.1 depois da migration
// `20261219760000_v4_callback_no_contrato_do_gifts.sql`, gerada em Postgres
// descartável (um UPDATE de status por caso). A edge `notify-v4-quote-status`
// do Champions manda esse corpo cru para `receive-crm-callback`.
//
// Se o `CallbackSchema` mudar e deixar de aceitar estes corpos, o Gifts volta
// a recusar todo status de orçamento vindo do CRM: ajuste o Champions junto.
//
// Fica fora da pasta receive-crm-callback/ de propósito: lá o push na main
// dispara o E2E que bate no banco de produção (e2e-crm-callback-approved.yml).
//
// Rodar: deno test -A --config supabase/functions/deno.json \
//          supabase/functions/tests/crm-callback-contrato-champions_test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

// index.ts chama Deno.serve no topo do módulo; as variáveis precisam existir
// antes do import (mesmo padrão de receive-crm-callback/index.test.ts).
Deno.env.set("SUPABASE_URL", Deno.env.get("SUPABASE_URL") ?? "https://fake.supabase.co");
Deno.env.set(
  "SUPABASE_SERVICE_ROLE_KEY",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "fake-service-role-key",
);
Deno.env.set("CRM_CALLBACK_API_KEY", Deno.env.get("CRM_CALLBACK_API_KEY") ?? "fake-key");

const { CallbackSchema, isAllowedEventType } = await import("../receive-crm-callback/index.ts");

const base = {
  quote_id: "11111111-1111-4111-8111-111111111111",
  updated_at: "2026-12-13T15:55:23.197631-03:00",
  crm_quote_id: "11111111-1111-4111-8111-111111111111",
  quote_number: "ORC-1",
  external_quote_id: "22222222-2222-4222-8222-222222222222",
  total: 1500.5,
};

const CORPOS_DO_CHAMPIONS = [
  { ...base, status: "sent", new_status: "sent", event_type: "sent_to_client", occurred_at: "2026-12-13T18:55:23.202070Z", payload: { total_value: 1500.5, quote_number: "ORC-1" } },
  { ...base, status: "approved", new_status: "approved", event_type: "approved", occurred_at: "2026-12-13T18:55:23.204688Z", payload: { total_value: 1500.5, quote_number: "ORC-1" } },
  { ...base, status: "rejected", new_status: "rejected", event_type: "rejected", occurred_at: "2026-12-13T18:55:23.205246Z", payload: { total_value: 1500.5, quote_number: "ORC-1", rejection_reason: "preço alto" } },
  { ...base, status: "expired", new_status: "expired", event_type: "expired", occurred_at: "2026-12-13T18:55:23.205978Z", payload: { total_value: 1500.5, quote_number: "ORC-1" } },
  { ...base, status: "converted", new_status: "converted", event_type: "order_created", occurred_at: "2026-12-13T18:55:23.206472Z", payload: { total_value: 1500.5, quote_number: "ORC-1" } },
];

for (const corpo of CORPOS_DO_CHAMPIONS) {
  Deno.test(`contrato Champions: status ${corpo.status} -> ${corpo.event_type} é aceito`, () => {
    const r = CallbackSchema.safeParse(corpo);
    assert(r.success, `recusado: ${JSON.stringify(r.success ? null : r.error.flatten())}`);
    assert(isAllowedEventType(r.data.event_type));
    assertEquals(r.data.external_quote_id, corpo.external_quote_id);
    assertEquals(r.data.crm_quote_id, corpo.crm_quote_id);
    assertEquals(r.data.occurred_at, corpo.occurred_at);
    assertEquals(r.data.payload.total_value, 1500.5);
    assertEquals(r.data.payload.rejection_reason, corpo.event_type === "rejected" ? "preço alto" : undefined);
  });
}

const MUDANCA = {
  external_quote_id: base.external_quote_id,
  event_type: "change_requested",
  occurred_at: "2026-12-27T18:55:23.206472Z",
  payload: {
    champions_mudanca_id: "33333333-3333-4333-8333-333333333333",
    change_text: "Trocar a cor da caneta para verde",
    change_channel: "whatsapp",
  },
};

Deno.test("contrato Champions: mudança pedida é aceita completa", () => {
  const r = CallbackSchema.safeParse(MUDANCA);
  assert(r.success, `recusado: ${JSON.stringify(r.success ? null : r.error.flatten())}`);
  assert(isAllowedEventType(r.data.event_type));
});

Deno.test("contrato Champions: mudança pedida sem chave, texto ou canal válido é recusada", () => {
  for (const [campo, ruim] of [
    ["champions_mudanca_id", undefined],
    ["champions_mudanca_id", "1"],
    ["change_text", undefined],
    ["change_text", " a "],
    ["change_text", "a".repeat(2001)],
    ["change_channel", undefined],
    ["change_channel", "sinal"],
  ] as const) {
    const r = CallbackSchema.safeParse({ ...MUDANCA, payload: { ...MUDANCA.payload, [campo]: ruim } });
    assertEquals(r.success, false, `aceitou ${campo}=${String(ruim).slice(0, 10)}`);
    assert(!JSON.stringify(r.error?.flatten()).includes(MUDANCA.payload.change_text));
  }
});

Deno.test("contrato Champions: os 5 status aceitos estão cobertos", () => {
  assertEquals(
    new Set(CORPOS_DO_CHAMPIONS.map((c) => c.event_type)).size,
    5,
  );
});

Deno.test("formato antigo do Champions (quote_status_changed, sem occurred_at) é recusado", () => {
  // Corpo que o Champions mandava até 20261219760000 — causa de todo status
  // de orçamento cair em dead letter no CRM.
  const legado = {
    external_quote_id: base.external_quote_id,
    quote_id: base.quote_id,
    new_status: "approved",
    quote_number: "ORC-1",
    total: 1500.5,
    updated_at: base.updated_at,
  };
  const r = CallbackSchema.safeParse(legado);
  assert(!r.success);
  const campos = Object.keys(r.error.flatten().fieldErrors);
  assert(campos.includes("event_type"), campos.join(","));
  assert(campos.includes("occurred_at"), campos.join(","));
});
