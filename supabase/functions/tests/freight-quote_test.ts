import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { carregarHandler, json, pedido, PESSOAS, token } from './_handler-local.ts';

// IP público literal: a proteção contra destino interno não precisa de DNS e o fetch é falso.
const LOGGI = 'https://93.184.216.34/cotar';
const { handler, mundo } = await carregarHandler('../freight-quote/index.ts', PESSOAS, {
  LOGGI_FREIGHT_QUOTE_URL: LOGGI,
  LOGGI_SERVICE_KEY: 'chave-de-teste',
});

const PEDIDO = {
  origin_cep: '01001-000',
  destination_cep: '30110-000',
  declared_value_brl: 799.9,
  volumes: [{ height_cm: 30, width_cm: 40, length_cm: 50, weight_g: 1200 }],
};
const COTACAO = {
  quote_id: 'q1',
  computed_at: '2026-12-27T10:00:00Z',
  options: [
    {
      carrier: 'loggi',
      service: 'expresso',
      price_brl: 37.99,
      transit_business_days: 3,
      option_id: 'o1',
    },
  ],
};

const paraTransportadora = () => mundo.chamadas.filter((c) => c.caminho === '/cotar');
function transportadora(resposta: () => Response) {
  mundo.chamadas = [];
  mundo.responder = (c) => (c.caminho === '/cotar' ? resposta() : undefined);
}
const cotar = (corpo: unknown, logado = true) =>
  handler(pedido(corpo, logado ? token('vendedor') : undefined));

Deno.test('frete: sem login é 401 e não chama a transportadora', async () => {
  transportadora(() => json(COTACAO));
  assertEquals((await cotar(PEDIDO, false)).status, 401);
  assertEquals(paraTransportadora().length, 0);
});

Deno.test('frete: valor zero, CEP torto ou sem volume são recusados antes de sair', async () => {
  for (const ruim of [
    { ...PEDIDO, declared_value_brl: 0 },
    { ...PEDIDO, destination_cep: '30110000' },
    { ...PEDIDO, volumes: [] },
  ]) {
    transportadora(() => json(COTACAO));
    assertEquals((await cotar(ruim)).status, 400);
    assertEquals(paraTransportadora().length, 0);
  }
});

Deno.test('frete: o preço devolvido é o da transportadora, centavo a centavo', async () => {
  transportadora(() => json(COTACAO));
  const res = await cotar(PEDIDO);
  assertEquals(res.status, 200);
  assertEquals((await res.json()).options[0].price_brl, 37.99);
  assertEquals(paraTransportadora()[0]?.corpo, PEDIDO);
});

Deno.test('frete: preço zero ou negativo da transportadora não chega à tela', async () => {
  for (const price_brl of [0, -5]) {
    transportadora(() => json({ ...COTACAO, options: [{ ...COTACAO.options[0], price_brl }] }));
    const res = await cotar(PEDIDO);
    assertEquals(paraTransportadora().length, 1);
    assertEquals(res.status, 502);
    assertEquals((await res.json()).error, 'carrier_error');
  }
});

Deno.test(
  'frete: chave recusada pela transportadora vira 502, não 401 para o vendedor',
  async () => {
    transportadora(() => json({ error: 'unauthorized' }, 401));
    assertEquals((await cotar(PEDIDO)).status, 502);
    assertEquals(paraTransportadora().length, 1);
  },
);

Deno.test('frete: acima do limite, ou sem conseguir conferir o limite, é 429', async () => {
  const respostas = [
    () => json([{ allowed: false, remaining: 0, reset_at: new Date(Date.now() + 30_000) }]),
    () => json({ message: 'banco fora' }, 500),
  ];
  for (const limite of respostas) {
    mundo.chamadas = [];
    mundo.responder = (c) =>
      c.caminho === '/rest/v1/rpc/check_edge_rate_limit' ? limite() : undefined;
    assertEquals((await cotar(PEDIDO)).status, 429);
    assertEquals(paraTransportadora().length, 0);
  }
});
