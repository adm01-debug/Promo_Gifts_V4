import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { lerRespostaNomes, montarMensagensNomes, readConfigNomes } from './nomes.ts';
import {
  avaliarComplemento,
  chaveDoNome,
  decidirGrupo,
  type Grupo,
  padronizarComplemento,
  type ProdutoNome,
} from './nomes-regras.ts';

const produto = (extra: Partial<ProdutoNome> = {}): ProdutoNome => ({
  id: 'p1',
  nome: 'Copo térmico',
  descricao:
    'Copo térmico em aço inox com tampa de bambu e anel de silicone, formato redondo. Capacidade de 500ml.',
  descricaoCurta: null,
  materiais: ['Aço Inox', 'Bambu'],
  capacidadeMl: 500,
  capacidade: null,
  medidas: '17,5 x 8,0 cm',
  codigos: ['CO9250P'],
  criadoEm: '2026-07-15T00:00:00Z',
  ...extra,
});

const motivo = (complemento: string, extra: Partial<ProdutoNome> = {}): string => {
  const v = avaliarComplemento(produto(extra), complemento);
  return v.ok ? '' : v.motivo;
};

const aceito = (complemento: string, extra: Partial<ProdutoNome> = {}): string => {
  const v = avaliarComplemento(produto(extra), complemento);
  return v.ok ? v.nome : `recusado: ${v.motivo}`;
};

Deno.test('o nome começa pelo atual e ganha só o que está nos dados', () => {
  assertEquals(
    aceito('em aço inox com tampa de bambu'),
    'Copo térmico em aço inox com tampa de bambu',
  );
  assertEquals(aceito('500ml com tampa de bambu'), 'Copo térmico 500 ml com tampa de bambu');
  assertEquals(aceito('Copo térmico redondo'), 'Copo térmico redondo');
});

Deno.test('capacidade no padrão do catálogo', () => {
  assertEquals(padronizarComplemento('1700ml'), '1,7 l');
  assertEquals(padronizarComplemento('1.7L'), '1,7 l');
  assertEquals(padronizarComplemento('1.500 ml'), '1,5 l');
  assertEquals(padronizarComplemento('350 ML'), '350 ml');
  assertEquals(padronizarComplemento('Com cabo USB-A e Tipo C'), 'com cabo USB-A e tipo C');
  assertEquals(padronizarComplemento('com capa TPR'), null);
});

Deno.test('português sem preposição é recusado', () => {
  assert(motivo('aço inox tampa bambu').startsWith('falta preposição'));
  assert(motivo('com tampa bambu').startsWith('falta preposição'));
  assertEquals(motivo('em aço inox com'), 'frase incompleta');
});

Deno.test('enumeração, polegadas e sigla escrita nos dados passam', () => {
  const kit = {
    nome: 'Kit executivo',
    descricao: 'Caderneta, caneta e porta-cartões com proteção RFID. Faca de 8". Quatro peças.',
    materiais: [],
    capacidadeMl: null,
    medidas: null,
  };
  assertEquals(
    aceito('com caderneta, caneta e porta-cartões', kit),
    'Kit executivo com caderneta, caneta e porta-cartões',
  );
  assertEquals(aceito('com faca de 8"', kit), 'Kit executivo com faca de 8 polegadas');
  assertEquals(aceito('com proteção RFID', kit), 'Kit executivo com proteção RFID');
  assertEquals(aceito('com 4 peças', kit), 'Kit executivo com 4 peças');
  assert(motivo('com proteção NFC', kit).startsWith('sem base nos dados'));
  assertEquals(motivo('com faca.caneta', kit), 'pontuação no meio');
  assertEquals(motivo('com 6 peças', kit), 'sem base nos dados: "6"');
});

Deno.test('dado que não existe no produto não entra', () => {
  assert(motivo('com alça de couro').startsWith('sem base nos dados'));
  assert(motivo('750 ml').startsWith('sem base nos dados'));
  assert(motivo('com tampa de vidro').startsWith('sem base nos dados'));
});

Deno.test('medida de altura e largura sozinha não diferencia', () => {
  assertEquals(motivo('altura 17,5 cm largura 8 cm'), 'só a medida não diferencia');
  assertEquals(motivo('17,5 x 8 cm'), 'só a medida não diferencia');
  assertEquals(motivo('17,5 cm'), 'só a medida não diferencia');
});

Deno.test('sem cor, elogio, código, repetição nem excesso', () => {
  assert(motivo('com tampa preta').startsWith('cor no nome'));
  assert(motivo('elegante com tampa de bambu').startsWith('elogio no nome'));
  assertEquals(motivo('CO9250P'), 'código no nome');
  assert(motivo('térmico com tampa de bambu').startsWith('repete'));
  assertEquals(
    motivo('redondo em aço inox com tampa de bambu e anel de silicone'),
    'mais de 6 palavras',
  );
  assertEquals(motivo(''), 'os dados não mostram diferença clara');
  assertEquals(
    motivo('com tampa de bambu', { nome: 'Copo '.repeat(15).trim() }),
    'passa de 90 caracteres',
  );
});

Deno.test('outro nome para o mesmo material conta como repetição', () => {
  const pu = { nome: 'Nécessaire PU', descricao: 'Nécessaire em couro sintético com zíper.' };
  assert(motivo('em couro sintético com zíper', { ...pu, materiais: ['PU'] }).startsWith('repete'));
  const comMaterial = { nome: 'Bolsa em poliéster', descricao: 'Bolsa de poliéster e PVC.' };
  assertEquals(motivo('em PVC', comMaterial), 'o nome já diz o material');
});

Deno.test('material diferente do que o nome diz é recusado', () => {
  const leque = { nome: 'Leque de plástico', descricao: 'Leque em inox 304 com tampa rosqueável.' };
  assertEquals(motivo('em inox 304 com tampa rosqueável', leque), 'o nome já diz outro material');
  const mochila = { nome: 'Mochila PU 26L', descricao: 'Mochila em PVC flexível.' };
  assertEquals(motivo('em PVC flexível', mochila), 'o nome já diz outro material');
  const garrafa = { nome: 'Garrafa plástica 700ml', descricao: 'Garrafa em PVC flocado.' };
  assertEquals(aceito('em PVC flocado', garrafa), 'Garrafa plástica 700ml em PVC flocado');
  const chaveiro = { nome: 'Chaveiro poliéster', descricao: 'Chaveiro em formato quadrado.' };
  assertEquals(aceito('em formato quadrado', chaveiro), 'Chaveiro poliéster em formato quadrado');
});

Deno.test('bolsa no nome não impede falar do bolso', () => {
  const bolsa = {
    nome: 'Bolsa térmica',
    descricao: 'Bolsa térmica com bolso frontal.',
    materiais: [],
    capacidadeMl: null,
  };
  assertEquals(aceito('com bolso frontal', bolsa), 'Bolsa térmica com bolso frontal');
});

Deno.test('a chave ignora ordem, preposição e forma de escrever a capacidade', () => {
  assertEquals(chaveDoNome('Garrafa 500ml em inox'), chaveDoNome('Garrafa em aço inox 500 ml'));
  assert(chaveDoNome('Garrafa 500 ml') !== chaveDoNome('Garrafa 750 ml'));
});

const grupo = (produtos: ProdutoNome[], ocupados: string[] = []): Grupo => ({
  nome: 'Copo térmico',
  produtos,
  ocupados,
});

Deno.test('dois produtos que ficariam iguais continuam como estão', () => {
  const g = grupo([produto(), produto({ id: 'p2' }), produto({ id: 'p3' })]);
  const v = decidirGrupo(
    g,
    new Map([
      [0, 'com tampa de bambu'],
      [1, 'com tampa de bambu'],
      [2, 'redondo'],
    ]),
  );
  assertEquals(
    v.map((x) => x.ok),
    [false, false, true],
  );
});

Deno.test('não repete o nome de outro produto ativo', () => {
  const g = grupo([produto()], ['Copo térmico com tampa em bambu']);
  const [v] = decidirGrupo(g, new Map([[0, 'com tampa de bambu']]));
  assertEquals(v, { ok: false, motivo: 'outro produto ficaria com o mesmo nome' });
});

Deno.test('o pedido leva os dados de cada um e nenhum código', () => {
  const [sistema, pedido] = montarMensagensNomes(grupo([produto()], ['Copo térmico redondo']));
  assert(sistema?.content.includes('No máximo 6 palavras'));
  assert(pedido?.content.includes('Nomes já usados: Copo térmico redondo'));
  assert(pedido?.content.includes('capacidade: 500 ml'));
  assert(!pedido?.content.includes('CO9250P'));
});

Deno.test('resposta cortada ou fora do formato é ilegível', () => {
  const corpo = (content: string, finish = 'stop') => ({
    choices: [{ finish_reason: finish, message: { content } }],
  });
  assertEquals(lerRespostaNomes(corpo('{}'), 1), null);
  assertEquals(lerRespostaNomes(corpo('{"itens":[]}', 'length'), 1), null);
  const lida = lerRespostaNomes(
    corpo('{"itens":[{"id":1,"complemento":"a"},{"id":9,"complemento":"b"}]}'),
    2,
  );
  assertEquals([...(lida ?? [])], [[0, 'a']]);
});

Deno.test('a chave geral nasce desligada', () => {
  assertEquals(readConfigNomes(undefined), { ligado: false, lote: 10, lotesPorExecucao: 5 });
  assertEquals(readConfigNomes({ ligado: 'sim', lote: 99 }).ligado, false);
  assertEquals(readConfigNomes({ ligado: true, lote: 4 }).lote, 4);
});
