import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  conferirTexto,
  corpoDoPedido,
  dadosDoProduto,
  DEFAULT_CONFIG,
  horarioDePico,
  inicioDoDia,
  lerResposta,
  MODEL,
  montarMensagens,
  precoDoModelo,
  readConfig,
  somarGasto,
  type TextoGerado,
  usoDaResposta,
} from './logic.ts';

const ctx = {
  name: 'Garrafa térmica inox 500ml',
  description: '<p>Parede dupla, mantém a temperatura por 12 horas. Medidas 265 x 70 mm.</p>',
  materials: ['Aço inox'],
  colors: ['Preto', 'Azul'],
  min_quantity: null,
  dimensions_display: '265 x 70 mm',
  capacity: '500',
  supplier_code: 'XBZ',
};
const produto = { nome: ctx.name, codigos: ['XBZ-04821', '04821'] };

const texto = (descricao: string): TextoGerado => ({
  titulo: 'Garrafa térmica de inox 500 ml',
  descricao,
  resumo: 'Garrafa de inox para campanhas.',
});

const conferir = (descricao: string) =>
  conferirTexto(texto(descricao), dadosDoProduto(ctx, {}), produto);

Deno.test('aprova medidas e materiais que estão nos dados, inclusive convertidos', () => {
  assertEquals(conferir('Aço inox, 0,5 litro, 26,5 cm de altura e 12 h de temperatura.'), []);
  assertEquals(conferir('Mede 265 x 70 mm. Leva 500ml.'), []);
});

Deno.test('recusa número, medida, prazo e percentual inventados', () => {
  assertEquals(conferir('Mantém gelado por 24 horas.'), ['número "24 horas"']);
  assertEquals(conferir('Mede 30 cm de altura.'), ['número "30 cm"']);
  assertEquals(conferir('Pedido a partir de 50 unidades.'), ['número "50"']);
  assertEquals(conferir('Feita com 100% de cuidado.'), ['número "100 %"']);
  assertEquals(conferir('Pesa 500 kg.'), ['número "500 kg"']);
});

Deno.test('recusa material, certificação, garantia e prazo sem base', () => {
  assertEquals(conferir('Tampa de bambu com selo FSC.'), ['bambu', 'selo FSC']);
  assertEquals(conferir('Produto certificado e livre de BPA.'), ['livre de BPA', 'certificação']);
  assertEquals(conferir('Com garantia e pronta entrega, garantia de fábrica.'), [
    'garantia',
    'pronta entrega',
  ]);
});

Deno.test('recusa fornecedor, código de referência e preço', () => {
  const problemas = conferir('Linha XBZ, ref. XBZ-04821, por R$ 500.');
  for (const esperado of ['nome do fornecedor', 'código de referência', 'preço']) {
    assert(problemas.includes(esperado), `${esperado} em ${problemas.join(', ')}`);
  }
});

Deno.test('B2B e 3D não contam como número', () => {
  assertEquals(conferir('Ideal para ações B2B com acabamento 3D.'), []);
});

const resposta = (conteudo: string, fim = 'stop') => ({
  choices: [{ finish_reason: fim, message: { content: conteudo } }],
});
const valido = JSON.stringify({
  ai_title: 'Título',
  ai_description: `${'Texto de venda completo. '.repeat(12)}`,
  ai_summary: 'Resumo completo.',
});

Deno.test('lê a resposta válida e recusa cortada, vazia, fora de formato ou incompleta', () => {
  assert(lerResposta(resposta(valido)).ok);
  const motivos = [
    resposta(valido, 'length'),
    resposta(''),
    resposta('texto solto'),
    resposta(JSON.stringify({ ai_title: 'Só o título' })),
    resposta(valido.replace('Resumo completo.', 'Resumo pela')),
    {},
  ].map((body) => {
    const lida = lerResposta(body);
    return lida.ok ? 'ok' : lida.motivo;
  });
  assertEquals(motivos, [
    'resposta cortada',
    'resposta vazia',
    'resposta não é JSON',
    'faltou título, descrição ou resumo',
    'texto termina no meio da frase',
    'resposta vazia',
  ]);
});

Deno.test('o pedido usa só o Flash, sem raciocínio, e avisa o que não pode inventar', () => {
  const messages = montarMensagens(ctx, {}, 'número "24 horas"');
  const corpo = corpoDoPedido(messages);
  assertEquals(corpo.model, 'deepseek-flash');
  assertEquals(corpo.thinking, { type: 'disabled' });
  const pedido = messages[1]?.content ?? '';
  assert(pedido.includes('Capacidade: 500'));
  assert(pedido.includes('quantidade mínima não foi informada'));
  assert(pedido.includes('número "24 horas"'));
});

Deno.test('configuração inválida cai no padrão; preço informado errado vira desconhecido', () => {
  assertEquals(readConfig(null), { ...DEFAULT_CONFIG, precoFixo: undefined });
  const lida = readConfig({
    pausado: true,
    lote: 99,
    teto_diario_usd: -1,
    teto_carga_inicial_usd: 2,
  });
  assertEquals(
    [lida.pausado, lida.lote, lida.tetoDiarioUsd, lida.tetoCargaInicialUsd],
    [true, 5, 0.5, 2],
  );
  const errado = readConfig({ precos_usd_por_milhao: { entrada: 'x' } });
  assertEquals(precoDoModelo(MODEL, new Date(), errado.precoFixo), null);
  assertEquals(precoDoModelo('outro-modelo', new Date()), null);
});

Deno.test('preço oficial: pico em dia útil, metade fora dele', () => {
  const pico = new Date('2026-12-28T07:00:00Z');
  const fora = new Date('2026-12-27T07:00:00Z');
  assert(horarioDePico(pico));
  assert(!horarioDePico(fora));
  assertEquals(precoDoModelo(MODEL, pico)?.saida, 1.2);
  assertEquals(precoDoModelo(MODEL, fora)?.saida, 0.6);
  assertEquals(precoDoModelo(MODEL, fora, undefined, true)?.saida, 1.2);
});

Deno.test('uso separa o que veio do cache', () => {
  assertEquals(
    usoDaResposta({
      usage: { prompt_tokens: 100, completion_tokens: 40, prompt_cache_hit_tokens: 60 },
    }),
    { entradaCache: 60, entrada: 40, saida: 40 },
  );
  assertEquals(usoDaResposta({}), null);
});

Deno.test('o dia vira à meia-noite de Brasília', () => {
  const agora = new Date('2026-12-28T02:00:00Z');
  assertEquals(new Date(inicioDoDia(agora)).toISOString(), '2026-12-27T03:00:00.000Z');
  assertEquals(
    somarGasto(
      [
        { custo: 1, criadoEm: '2026-12-27T04:00:00Z', carga: 'inicial' },
        { custo: 2, criadoEm: '2026-12-26T04:00:00Z', carga: 'inicial' },
        { custo: 4, criadoEm: '2026-12-27T05:00:00Z', carga: 'diaria' },
      ],
      agora,
    ),
    { hoje: 5, inicial: 3 },
  );
});

Deno.test('sem certificação o pedido proíbe a palavra; no Só Marcas o campo é garantia', () => {
  const semNada = montarMensagens(ctx, {})[1]?.content ?? '';
  assert(semNada.includes('Não há certificação informada'));
  const somarcas = {
    ...ctx,
    supplier_code: 'SOMARCAS',
    certificates: ['contra defeitos de fabricação'],
  };
  assert((montarMensagens(somarcas, {})[1]?.content ?? '').includes('chame de garantia'));
  const dados = dadosDoProduto(somarcas, {});
  assertEquals(
    conferirTexto(texto('Com garantia contra defeitos de fabricação.'), dados, produto),
    [],
  );
});

Deno.test('recusa característica que os dados não trazem e limpa o marcador do cadastro', () => {
  assertEquals(conferir('Compartimento interno acolchoado e impermeável.'), [
    'acolchoado',
    'impermeável',
  ]);
  const pedido =
    montarMensagens({ ...ctx, materials: ['Plástico Genérico'] }, {})[1]?.content ?? '';
  assert(pedido.includes('Materiais: Plástico\n'), pedido);
});
