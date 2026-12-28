import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { DEFAULT_CONFIG, type Config, type GastoRow } from './logic.ts';
import {
  camposAEscrever,
  executarLote,
  type Gravacao,
  type ItemFila,
  type Lancamento,
  type Produto,
} from './run.ts';

const item = (n: number, extra: Partial<ItemFila> = {}): ItemFila => ({
  id: `fila-${n}`,
  productId: `p-${n}`,
  tipo: 'all',
  tentativas: 1,
  maxTentativas: 3,
  criadoEm: '2026-07-15T00:00:00Z',
  ultimoErro: null,
  ...extra,
});

const produto = (n: number, extra: Partial<Produto> = {}): Produto => ({
  id: `p-${n}`,
  nome: 'Caneca de cerâmica',
  titulo: null,
  descricao: null,
  resumo: null,
  travados: [],
  sku: null,
  referencia: null,
  ...extra,
});

const bom = {
  ai_title: 'Caneca de cerâmica para a sua marca',
  ai_description: 'Caneca de cerâmica para o dia a dia da equipe. '.repeat(6).trim(),
  ai_summary: 'Caneca de cerâmica para campanhas.',
};

const resposta = (conteudo: unknown = bom, status = 200, corpoErro = '') =>
  status === 200
    ? new Response(
        JSON.stringify({
          model: 'deepseek-flash',
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(conteudo) } }],
          usage: { prompt_tokens: 1000, completion_tokens: 500 },
        }),
      )
    : new Response(corpoErro, { status });

function cenario(opcoes: {
  config?: Partial<Config>;
  fila?: ItemFila[];
  produtos?: Produto[];
  gastos?: GastoRow[];
  chamar?: (n: number) => Response | Promise<Response>;
  falhaAoGravar?: boolean;
}) {
  const fila = opcoes.fila ?? [item(1), item(2)];
  const registro = {
    retiradas: 0,
    chamadas: 0,
    devolvidos: [] as string[],
    marcados: [] as Array<[string, string, string]>,
    gravados: [] as Array<[string, Gravacao]>,
    lancamentos: new Map<string, Lancamento>(),
  };
  const agora = new Date('2026-12-28T12:00:00Z');
  const rodar = () =>
    executarLote({
      agora: () => agora,
      temChave: true,
      chamar: async () => {
        registro.chamadas++;
        return await (opcoes.chamar ?? (() => resposta()))(registro.chamadas);
      },
      store: {
        loadConfig: async () => ({ ...DEFAULT_CONFIG, ...opcoes.config }),
        saveState: async () => {},
        gastos: async () => [
          ...(opcoes.gastos ?? []),
          ...[...registro.lancamentos.values()].map((l) => ({
            custo: l.custo,
            criadoEm: agora.toISOString(),
            carga: l.metadata.carga === 'inicial' ? ('inicial' as const) : ('diaria' as const),
          })),
        ],
        dequeue: async () => {
          registro.retiradas++;
          return [...fila];
        },
        produtos: async () => opcoes.produtos ?? fila.map((_, i) => produto(i + 1)),
        contexto: async () => ({
          ctx: { name: 'Caneca de cerâmica', materials: ['Cerâmica'] },
          config: {},
        }),
        devolver: async (i) => {
          registro.devolvidos.push(i.id);
        },
        marcar: async (i, status, motivo) => {
          registro.marcados.push([i.id, status, motivo]);
        },
        registrar: async (l) => {
          const id = `log-${registro.lancamentos.size + 1}`;
          registro.lancamentos.set(id, l);
          return id;
        },
        atualizar: async (id, l) => {
          registro.lancamentos.set(id, l);
        },
        gravar: async (i, g) => {
          if (opcoes.falhaAoGravar) throw new Error('banco fora');
          registro.gravados.push([i.id, g]);
        },
      },
    });
  return { registro, rodar };
}

Deno.test('gera, grava e registra o custo real', async () => {
  const { registro, rodar } = cenario({});
  const estado = await rodar();
  assertEquals([estado.gravados, estado.motivo], [2, null]);
  assertEquals(registro.gravados[0]?.[1].titulo, bom.ai_title);
  const log = registro.lancamentos.get('log-1');
  // 12h UTC de segunda é fora do pico: 1000 x 0,15 + 500 x 0,60 por milhão.
  assertEquals([log?.status, log?.custo, log?.metadata.carga], ['success', 0.00045, 'inicial']);
});

Deno.test('pausado não retira nada da fila', async () => {
  const { registro, rodar } = cenario({ config: { pausado: true } });
  assertEquals((await rodar()).motivo, 'pausado');
  assertEquals([registro.retiradas, registro.chamadas], [0, 0]);
});

Deno.test('teto diário já atingido não retira nem chama', async () => {
  const { registro, rodar } = cenario({
    gastos: [{ custo: 0.5, criadoEm: '2026-12-28T11:00:00Z', carga: 'diaria' }],
  });
  assertEquals((await rodar()).motivo, 'teto_diario');
  assertEquals([registro.retiradas, registro.chamadas], [0, 0]);
});

Deno.test('não chama se a próxima chamada passaria do teto da carga inicial', async () => {
  const { registro, rodar } = cenario({
    gastos: [{ custo: 4.999, criadoEm: '2026-12-01T00:00:00Z', carga: 'inicial' }],
  });
  assertEquals((await rodar()).motivo, 'teto_carga_inicial');
  assertEquals(registro.chamadas, 0);
  assertEquals(registro.devolvidos, ['fila-1', 'fila-2']);
});

Deno.test('produto novo não conta no teto da carga inicial', async () => {
  const { registro, rodar } = cenario({
    fila: [item(1, { criadoEm: '2026-12-29T04:17:00Z' })],
    gastos: [{ custo: 5, criadoEm: '2026-12-01T00:00:00Z', carga: 'inicial' }],
  });
  assertEquals((await rodar()).gravados, 1);
  assertEquals(registro.lancamentos.get('log-1')?.metadata.carga, 'diaria');
});

Deno.test('sem preço conhecido para antes de gastar', async () => {
  const { registro, rodar } = cenario({ config: { precoFixo: null } });
  assertEquals((await rodar()).motivo, 'sem_preco');
  assertEquals([registro.retiradas, registro.chamadas], [0, 0]);
});

for (const [status, motivo] of [
  [401, 'chave_invalida'],
  [402, 'sem_saldo'],
  [429, 'limite_do_provedor'],
  [500, 'provedor_indisponivel'],
  [400, 'pedido_recusado'],
] as const) {
  Deno.test(`erro ${status} interrompe o lote sem gastar tentativa`, async () => {
    const { registro, rodar } = cenario({ chamar: () => resposta(null, status) });
    assertEquals((await rodar()).motivo, motivo);
    assertEquals(registro.chamadas, 1);
    assertEquals(registro.devolvidos, ['fila-1', 'fila-2']);
    assertEquals(registro.marcados, []);
    assertEquals(registro.lancamentos.get('log-1')?.custo, 0);
  });
}

Deno.test('texto com número inventado não é gravado e volta com o motivo', async () => {
  const inventado = { ...bom, ai_summary: 'Caneca para 50 pessoas.' };
  const { registro, rodar } = cenario({ fila: [item(1)], chamar: () => resposta(inventado) });
  const estado = await rodar();
  assertEquals([estado.gravados, estado.recusados, registro.gravados.length], [0, 1, 0]);
  assertEquals(registro.marcados, [
    ['fila-1', 'pending', 'Texto recusado: sem base nos dados: número "50"'],
  ]);
});

Deno.test('na última tentativa sai da fila para o agendamento diário não repetir', async () => {
  const { registro, rodar } = cenario({
    fila: [item(1, { tentativas: 3 })],
    chamar: () => resposta({ ai_title: 'x' }),
  });
  await rodar();
  assertEquals(registro.marcados[0]?.[1], 'skipped');
  assert(registro.marcados[0]?.[2].startsWith('Desistiu após 3 tentativas.'));
});

Deno.test('tempo esgotado mantém a reserva como custo e conta a tentativa', async () => {
  const { registro, rodar } = cenario({
    fila: [item(1)],
    chamar: () => {
      throw new DOMException('estourou', 'TimeoutError');
    },
  });
  await rodar();
  assert((registro.lancamentos.get('log-1')?.custo ?? 0) > 0);
  assertEquals(registro.marcados[0]?.[1], 'pending');
});

Deno.test('falha de gravação para o lote: não paga por texto que não entra', async () => {
  const { registro, rodar } = cenario({ falhaAoGravar: true });
  assertEquals((await rodar()).motivo, 'falha_ao_gravar');
  assertEquals(registro.chamadas, 1);
  assertEquals(registro.devolvidos, ['fila-2']);
  assertEquals(registro.marcados[0]?.[0], 'fila-1');
});

Deno.test('campo travado ou já preenchido não é sobrescrito', async () => {
  const { registro, rodar } = cenario({
    fila: [item(1), item(2)],
    produtos: [
      produto(1, { travados: ['ai_description'], titulo: 'Título da equipe' }),
      produto(2, { titulo: 'a', descricao: 'b', resumo: 'c' }),
    ],
  });
  const estado = await rodar();
  assertEquals([estado.gravados, estado.sem_acao, registro.chamadas], [1, 1, 1]);
  const gravado = registro.gravados[0]?.[1];
  assertEquals([gravado?.titulo, gravado?.descricao, gravado?.resumo], ['', '', bom.ai_summary]);
  assertEquals(registro.marcados[0]?.[1], 'skipped');
  assertEquals(camposAEscrever(item(1, { tipo: 'schema_json' }), produto(1)), {
    titulo: false,
    descricao: false,
    resumo: false,
  });
});
