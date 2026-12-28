import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { type Config, DEFAULT_CONFIG, type GastoRow } from './logic.ts';
import type { Grupo, ProdutoNome } from './nomes-regras.ts';
import { executarNomes } from './nomes-run.ts';
import { lerGrupo } from './nomes-store.ts';
import type { Lancamento } from './run.ts';

const produto = (id: string, descricao: string): ProdutoNome => ({
  id,
  nome: 'Copo térmico',
  descricao,
  descricaoCurta: null,
  materiais: [],
  capacidadeMl: null,
  capacidade: null,
  medidas: null,
  codigos: [],
  criadoEm: '2026-07-15T00:00:00Z',
});

const grupo: Grupo = {
  nome: 'Copo térmico',
  produtos: [
    produto('p1', 'Copo térmico com tampa de bambu.'),
    produto('p2', 'Copo térmico com alça de silicone.'),
    produto('p3', 'Copo térmico.'),
  ],
  ocupados: [],
};

const itens = [
  { id: 1, complemento: 'com tampa de bambu' },
  { id: 2, complemento: 'com alça de silicone' },
  { id: 3, complemento: '' },
];

const resposta = (conteudo = JSON.stringify({ itens })) =>
  new Response(
    JSON.stringify({
      model: 'deepseek-flash',
      choices: [{ finish_reason: 'stop', message: { content: conteudo } }],
      usage: { prompt_tokens: 1000, completion_tokens: 200 },
    }),
  );

function cenario(
  opcoes: {
    ligado?: boolean;
    config?: Partial<Config>;
    gastos?: GastoRow[];
    chamar?: () => Response;
    aplicar?: (id: string) => { ok: boolean; motivo: string };
  } = {},
) {
  const registro = {
    filas: 0,
    chamadas: 0,
    aplicados: [] as Array<[string, string]>,
    registrados: [] as Array<[string, string, boolean]>,
    lancamentos: [] as Lancamento[],
  };
  const agora = new Date('2026-12-28T12:00:00Z');
  const rodar = () =>
    executarNomes(
      {
        agora: () => agora,
        temChave: true,
        chamar: async () => {
          registro.chamadas++;
          return (opcoes.chamar ?? resposta)();
        },
        loadConfig: async () => ({ ...DEFAULT_CONFIG, ...opcoes.config }),
        store: {
          gastos: async () => opcoes.gastos ?? [],
          registrar: async (l) => String(registro.lancamentos.push(l) - 1),
          atualizar: async (id, l) => {
            registro.lancamentos[Number(id)] = l;
          },
        },
        nomes: {
          config: async () => ({
            ligado: opcoes.ligado ?? true,
            lote: 10,
            lotesPorExecucao: 5,
          }),
          // Devolve sempre o mesmo grupo: a execução tem de parar sozinha.
          fila: async () => {
            registro.filas++;
            return grupo;
          },
          aplicar: async (id, _esperado, novo) => {
            const feito = opcoes.aplicar?.(id) ?? { ok: true, motivo: '' };
            if (feito.ok) registro.aplicados.push([id, novo]);
            return feito;
          },
          registrar: async (id, motivo, falha) => {
            registro.registrados.push([id, motivo, falha]);
          },
          saveState: async () => {},
        },
      },
      agora.getTime(),
    );
  return { registro, rodar };
}

Deno.test('chave desligada: não lê fila nem gasta', async () => {
  const c = cenario({ ligado: false });
  assertEquals(await c.rodar(), null);
  assertEquals([c.registro.filas, c.registro.chamadas], [0, 0]);
});

Deno.test('aplica os nomes claros, registra os que ficam e não repete o grupo', async () => {
  const c = cenario();
  const estado = await c.rodar();
  assertEquals([estado?.trocados, estado?.mantidos, estado?.motivo], [2, 1, null]);
  assertEquals(c.registro.aplicados, [
    ['p1', 'Copo térmico com tampa de bambu'],
    ['p2', 'Copo térmico com alça de silicone'],
  ]);
  assertEquals(c.registro.registrados, [['p3', 'os dados não mostram diferença clara', false]]);
  assertEquals([c.registro.chamadas, c.registro.filas], [1, 2]);
  assertEquals(c.registro.lancamentos[0]?.metadata.job, 'nomes');
  assertEquals(c.registro.lancamentos[0]?.status, 'success');
});

Deno.test('o teto de gasto é o mesmo do texto de venda', async () => {
  const c = cenario({
    gastos: [{ custo: 0.5, criadoEm: '2026-12-28T11:00:00Z', carga: 'diaria' }],
  });
  assertEquals((await c.rodar())?.motivo, 'teto_diario');
  assertEquals(c.registro.chamadas, 0);
});

Deno.test('resposta ilegível volta para a fila como falha', async () => {
  const c = cenario({ chamar: () => resposta('não é json') });
  await c.rodar();
  assertEquals(
    c.registro.registrados.map((r) => r[2]),
    [true, true, true],
  );
  assertEquals(c.registro.aplicados, []);
});

Deno.test('nome que mudou no meio não é registrado; desligado para de aplicar', async () => {
  const mudou = cenario({ aplicar: () => ({ ok: false, motivo: 'o nome mudou' }) });
  await mudou.rodar();
  assertEquals(
    mudou.registro.registrados.map((r) => r[0]),
    ['p3'],
  );

  const desligado = cenario({ aplicar: () => ({ ok: false, motivo: 'desligado' }) });
  await desligado.rodar();
  assertEquals(desligado.registro.registrados, []);
});

Deno.test('banco recusando a gravação interrompe o trabalho', async () => {
  const c = cenario({
    aplicar: () => {
      throw new Error('sem permissão');
    },
  });
  assertEquals((await c.rodar())?.motivo, 'falha_ao_gravar');
});

Deno.test('sem saldo não marca produto nenhum', async () => {
  const c = cenario({ chamar: () => new Response('', { status: 402 }) });
  assertEquals((await c.rodar())?.motivo, 'sem_saldo');
  assertEquals(c.registro.registrados, []);
});

Deno.test('lê o grupo que o banco devolve e ignora fila vazia', () => {
  assertEquals(lerGrupo(null), null);
  const lido = lerGrupo({
    grupo: 'Copo térmico',
    produtos: [{ id: 'p1', nome: 'Copo térmico', materiais: ['Inox', 3], capacidade_ml: 500 }],
    ocupados: ['Copo térmico redondo'],
  });
  assertEquals(lido?.produtos[0]?.materiais, ['Inox']);
  assertEquals(lido?.produtos[0]?.capacidadeMl, 500);
  assertEquals(lido?.ocupados, ['Copo térmico redondo']);
});
