/**
 * Contrato de leitura de `catalog_analytics` / `voice_command_logs` e das
 * agregações que a tela /admin/uso-do-catalogo exibe.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';

interface Resposta {
  data: unknown[] | null;
  error: unknown;
}

const chamadas: string[] = [];
const paginasPorTabela = new Map<string, unknown[][]>();
const indicePorTabela = new Map<string, number>();

function criarChain(tabela: string) {
  const chain = {
    select(colunas: string) {
      chamadas.push(`${tabela}.select(${colunas})`);
      return chain;
    },
    eq(coluna: string, valor: unknown) {
      chamadas.push(`${tabela}.eq(${coluna}=${String(valor)})`);
      return chain;
    },
    gte(coluna: string, valor: unknown) {
      chamadas.push(`${tabela}.gte(${coluna}=${String(valor)})`);
      return chain;
    },
    order(coluna: string) {
      chamadas.push(`${tabela}.order(${coluna})`);
      return chain;
    },
    range(de: number, ate: number) {
      chamadas.push(`${tabela}.range(${de}-${ate})`);
      return chain;
    },
    then(resolve: (r: Resposta) => unknown) {
      const i = indicePorTabela.get(tabela) ?? 0;
      indicePorTabela.set(tabela, i + 1);
      const pagina = (paginasPorTabela.get(tabela) ?? [])[i] ?? [];
      return Promise.resolve(resolve({ data: pagina, error: null }));
    },
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (tabela: string) => criarChain(tabela) },
}));

// `useQuery` devolve as próprias opções: o teste roda só a `queryFn`, sem React.
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  agregarOrdenacao,
  agregarVoz,
  corteIso,
  lerSortEventData,
  useCatalogUsageAnalytics,
  type SortEventoBruto,
  type UsoDoCatalogo,
  type VoiceLogBruto,
} from '../useCatalogUsageAnalytics';

beforeEach(() => {
  chamadas.length = 0;
  paginasPorTabela.clear();
  indicePorTabela.clear();
});

function evento(
  sortBy: string,
  extra: Record<string, unknown> = {},
  user = 'u1',
  created = '2026-10-01T10:00:00Z',
): SortEventoBruto {
  return {
    user_id: user,
    created_at: created,
    event_data: { sortBy, hasSearch: false, resultsCount: 10, previousSortBy: null, ...extra },
  };
}

describe('lerSortEventData', () => {
  it('aceita o formato gravado pela vitrine', () => {
    expect(
      lerSortEventData({
        url: 'https://x/?sort=name',
        sortBy: 'name',
        hasSearch: true,
        resultsCount: 232,
        previousSortBy: 'newest',
      }),
    ).toEqual({ sortBy: 'name', previousSortBy: 'newest', hasSearch: true, resultsCount: 232 });
  });

  it('recusa registro fora do formato em vez de derrubar a agregação', () => {
    expect(lerSortEventData(null)).toBeNull();
    expect(lerSortEventData('name')).toBeNull();
    expect(lerSortEventData([])).toBeNull();
    expect(lerSortEventData({ sortBy: '' })).toBeNull();
    expect(lerSortEventData({ sortBy: 42 })).toBeNull();
  });

  it('normaliza campos ausentes sem inventar valor', () => {
    expect(lerSortEventData({ sortBy: 'name' })).toEqual({
      sortBy: 'name',
      previousSortBy: null,
      hasSearch: false,
      resultsCount: null,
    });
  });
});

describe('agregarOrdenacao', () => {
  it('conta por critério, calcula share e ordena do mais usado', () => {
    const uso = agregarOrdenacao([
      evento('price-asc'),
      evento('price-asc'),
      evento('name'),
      evento('price-desc'),
    ]);
    expect(uso.total).toBe(4);
    expect(uso.porOrdenacao[0]).toEqual({ sortBy: 'price-asc', n: 2, pct: 50 });
    expect(uso.porOrdenacao.map((o) => o.sortBy)).toEqual(['price-asc', 'name', 'price-desc']);
  });

  it('mede reordenação sobre tela vazia, que é tempo de venda perdido', () => {
    const uso = agregarOrdenacao([
      evento('name', { resultsCount: 0 }),
      evento('name', { resultsCount: 0 }),
      evento('name', { resultsCount: 50 }),
      evento('name', { resultsCount: 50 }),
    ]);
    expect(uso.semResultado).toBe(2);
    expect(uso.semResultadoPct).toBe(50);
  });

  it('conta a troca de critério e ignora troca para o mesmo critério', () => {
    const uso = agregarOrdenacao([
      evento('price-asc', { previousSortBy: 'name' }),
      evento('price-asc', { previousSortBy: 'name' }),
      evento('name', { previousSortBy: 'name' }),
    ]);
    expect(uso.transicoes).toEqual([{ de: 'name', para: 'price-asc', n: 2 }]);
  });

  it('separa a média de produtos na tela com e sem busca', () => {
    const uso = agregarOrdenacao([
      evento('name', { hasSearch: true, resultsCount: 100 }),
      evento('name', { hasSearch: true, resultsCount: 200 }),
      evento('name', { hasSearch: false, resultsCount: 3000 }),
    ]);
    expect(uso.comBusca).toBe(1 + 1);
    expect(uso.mediaResultadosComBusca).toBe(150);
    expect(uso.mediaResultadosSemBusca).toBe(3000);
  });

  it('conta pessoas distintas e a janela de datas', () => {
    const uso = agregarOrdenacao([
      evento('name', {}, 'u1', '2026-05-30T00:00:00Z'),
      evento('name', {}, 'u1', '2026-10-18T00:00:00Z'),
      evento('name', {}, 'u2', '2026-07-01T00:00:00Z'),
    ]);
    expect(uso.usuarios).toBe(2);
    expect(uso.primeiro).toBe('2026-05-30T00:00:00Z');
    expect(uso.ultimo).toBe('2026-10-18T00:00:00Z');
  });

  it('não divide por zero sem nenhum evento', () => {
    const uso = agregarOrdenacao([]);
    expect(uso).toMatchObject({ total: 0, semResultadoPct: 0, usuarios: 0, truncado: false });
    expect(uso.porOrdenacao).toEqual([]);
  });
});

describe('agregarVoz', () => {
  const log = (over: Partial<VoiceLogBruto>): VoiceLogBruto => ({
    id: 'v1',
    user_id: 'u1',
    transcript: 'buscar squeeze',
    action: 'answer',
    success: true,
    duration_ms: 1000,
    created_at: '2026-10-23T10:00:00Z',
    ...over,
  });

  it('separa concluído de falha e tira a média de tempo', () => {
    const uso = agregarVoz([
      log({ id: 'a', success: true, duration_ms: 2000 }),
      log({ id: 'b', success: false, duration_ms: 4000 }),
      log({ id: 'c', success: null, duration_ms: null }),
    ]);
    expect(uso.total).toBe(3);
    expect(uso.sucesso).toBe(1);
    expect(uso.falha).toBe(2);
    expect(uso.duracaoMediaMs).toBe(3000);
  });

  it('lista os comandos mais recentes primeiro', () => {
    const uso = agregarVoz([
      log({ id: 'antigo', created_at: '2026-06-03T10:00:00Z' }),
      log({ id: 'novo', created_at: '2026-10-23T10:00:00Z' }),
    ]);
    expect(uso.ultimos.map((u) => u.id)).toEqual(['novo', 'antigo']);
  });
});

describe('corteIso', () => {
  it('devolve null para "tudo" e para janela inválida', () => {
    const agora = new Date('2026-12-06T12:00:00.000Z');
    expect(corteIso(null, agora)).toBeNull();
    expect(corteIso(0, agora)).toBeNull();
    expect(corteIso(-5, agora)).toBeNull();
  });

  it('subtrai a janela em dias', () => {
    const agora = new Date('2026-12-06T12:00:00.000Z');
    expect(corteIso(30, agora)).toBe('2026-11-06T12:00:00.000Z');
  });
});

describe('contrato das consultas', () => {
  it('filtra event_type=sort e pagina até acabar, sem parar nas 1.000 primeiras', async () => {
    const primeira = Array.from({ length: 1000 }, (_, i) => evento('name', {}, `u${i % 3}`));
    paginasPorTabela.set('catalog_analytics', [primeira, [evento('price-asc')]]);
    paginasPorTabela.set('voice_command_logs', [[]]);

    const dados = await extrairQueryFn<UsoDoCatalogo>(useCatalogUsageAnalytics(null))();

    expect(chamadas).toContain('catalog_analytics.eq(event_type=sort)');
    expect(chamadas).toContain('catalog_analytics.range(0-999)');
    expect(chamadas).toContain('catalog_analytics.range(1000-1999)');
    expect(dados.ordenacao.total).toBe(1001);
    expect(dados.ordenacao.truncado).toBe(false);
  });

  it('aplica o recorte de período nas duas tabelas', async () => {
    paginasPorTabela.set('catalog_analytics', [[]]);
    paginasPorTabela.set('voice_command_logs', [[]]);

    await extrairQueryFn<UsoDoCatalogo>(useCatalogUsageAnalytics(30))();

    expect(chamadas.filter((c) => c.includes('.gte(created_at')).length).toBe(2);
  });

  it('não aplica recorte quando o período é "tudo"', async () => {
    paginasPorTabela.set('catalog_analytics', [[]]);
    paginasPorTabela.set('voice_command_logs', [[]]);

    await extrairQueryFn<UsoDoCatalogo>(useCatalogUsageAnalytics(null))();

    expect(chamadas.filter((c) => c.includes('.gte('))).toEqual([]);
  });
});

/** Os hooks devolvem as opções de `useQuery` (ver mock acima). */
function extrairQueryFn<R>(resultado: unknown): () => Promise<R> {
  const opts = resultado as { queryFn?: () => Promise<R> };
  if (typeof opts?.queryFn !== 'function') throw new Error('queryFn não encontrada');
  return opts.queryFn;
}
