import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NOVELTIES_PAGE_SIZE,
  formatBRL,
  mapHealth,
  mapNoveltyRow,
  mapSourceRow,
  mapStats,
  staleSources,
  useNoveltiesBySource,
  useNoveltiesPipeline,
  useNoveltiesStats,
  useNoveltyHealth,
  useNoveltySetFlags,
  type NoveltySourceRow,
} from '../useNoveltiesPipeline';
import { RlsDeniedError, SAFE_MESSAGES } from '@/lib/security/sanitize-error';

const untypedRpc = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();
const invalidateQueries = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
  useMutation: (opts: unknown) => opts,
  useQueryClient: () => ({ invalidateQueries }),
}));

type QueryLike<T> = { queryFn: () => Promise<T>; queryKey: unknown[] };
type MutationLike<I, O> = {
  mutationFn: (input: I) => Promise<O>;
  onSuccess: () => void;
  onError: (err: unknown) => void;
};

beforeEach(() => {
  untypedRpc.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  invalidateQueries.mockReset();
});

describe('mapNoveltyRow', () => {
  it('normaliza numero que vem como texto do postgrest', () => {
    const row = mapNoveltyRow({
      novelty_id: 'n1',
      product_id: 'p1',
      product_name: 'Caneca térmica',
      product_sku: 'SKU-1',
      source: 'XBZ',
      sale_price: '49.90',
      stock_quantity: '12',
      total_count: '2338',
      days_remaining: '5',
      is_active: true,
      is_highlighted: false,
    });
    expect(row.salePrice).toBe(49.9);
    expect(row.stockQuantity).toBe(12);
    expect(row.totalCount).toBe(2338);
    expect(row.daysRemaining).toBe(5);
    expect(row.isActive).toBe(true);
    expect(row.isHighlighted).toBe(false);
  });

  it('mantem days_remaining nulo quando a novidade nao expira', () => {
    const row = mapNoveltyRow({ novelty_id: 'n1', days_remaining: null });
    expect(row.daysRemaining).toBeNull();
    expect(row.expiresAt).toBeNull();
  });

  it('usa rotulo legivel quando falta nome ou sku', () => {
    const row = mapNoveltyRow({ novelty_id: 'n1', product_name: '   ', product_sku: null });
    expect(row.productName).toBe('Sem nome');
    expect(row.productSku).toBe('sem SKU');
    expect(row.source).toBe('sem fonte');
  });
});

describe('mapStats', () => {
  it('le os 8 contadores da RPC', () => {
    const s = mapStats({
      total: '2338',
      vigentes: '267',
      destaques_vigentes: '0',
      destaques_qualquer: '4',
      expirando_7d: '25',
      inativas: '2071',
      sem_imagem: '3',
      sem_preco: '7',
    });
    expect(s.total).toBe(2338);
    expect(s.vigentes).toBe(267);
    expect(s.destaquesVigentes).toBe(0);
    expect(s.destaquesQualquer).toBe(4);
    expect(s.expirando7d).toBe(25);
    expect(s.inativas).toBe(2071);
  });

  it('devolve zeros quando a RPC nao traz linha', () => {
    expect(mapStats(undefined).total).toBe(0);
  });
});

describe('mapSourceRow / mapHealth', () => {
  it('le a ultima deteccao por fonte', () => {
    const r = mapSourceRow({
      source: 'Ásia',
      total: '156',
      vigentes: '0',
      ultima_deteccao: '2026-07-03T00:00:00Z',
      dias_sem_novidade: '156',
    });
    expect(r.diasSemNovidade).toBe(156);
    expect(r.ultimaDeteccao).toBe('2026-07-03T00:00:00Z');
  });

  it('le o comparativo vitrine x esteira', () => {
    const h = mapHealth({
      frontend_badge_count: '300',
      db_pipeline_count: '267',
      diff: '33',
      total_raw: '2338',
      no_image: '3',
    });
    expect(h.frontendBadgeCount).toBe(300);
    expect(h.dbPipelineCount).toBe(267);
    expect(h.diff).toBe(33);
    expect(h.noImage).toBe(3);
  });
});

describe('staleSources', () => {
  function fonte(over: Partial<NoveltySourceRow> = {}): NoveltySourceRow {
    return {
      source: 'XBZ',
      total: 100,
      vigentes: 50,
      ultimaDeteccao: '2026-12-01T00:00:00Z',
      diasSemNovidade: 5,
      ...over,
    };
  }

  it('lista so as fontes paradas e ordena pela mais parada', () => {
    const r = staleSources([
      fonte(),
      fonte({ source: 'SPOT', diasSemNovidade: 177 }),
      fonte({ source: 'Ásia', diasSemNovidade: 156 }),
      fonte({ source: '88brindes', diasSemNovidade: 178 }),
    ]);
    expect(r.map((f) => f.source)).toEqual(['88brindes', 'SPOT', 'Ásia']);
  });

  it('ignora fonte sem data de deteccao', () => {
    expect(staleSources([fonte({ diasSemNovidade: null })])).toHaveLength(0);
  });

  it('aceita limite diferente de 30 dias', () => {
    expect(staleSources([fonte({ diasSemNovidade: 10 })], 7)).toHaveLength(1);
  });
});

describe('useNoveltiesPipeline', () => {
  it('manda status, fonte, busca e offset da pagina', async () => {
    untypedRpc.mockResolvedValue({ data: [{ novelty_id: 'n1' }], error: null });
    const q = useNoveltiesPipeline({
      status: 'destaques',
      source: 'XBZ',
      search: 'caneca',
      page: 2,
    }) as unknown as QueryLike<unknown[]>;
    const rows = await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_novelties_pipeline_list', {
      p_source: 'XBZ',
      p_supplier: null,
      p_status: 'destaques',
      p_search: 'caneca',
      p_limit: NOVELTIES_PAGE_SIZE,
      p_offset: 2 * NOVELTIES_PAGE_SIZE,
    });
    expect(rows).toHaveLength(1);
  });

  it('propaga erro da RPC (42501 de papel insuficiente)', async () => {
    untypedRpc.mockResolvedValue({
      data: null,
      error: { message: 'acesso restrito a administradores' },
    });
    const q = useNoveltiesPipeline({
      status: 'vigentes',
      source: null,
      search: null,
      page: 0,
    }) as unknown as QueryLike<unknown[]>;
    await expect(q.queryFn()).rejects.toMatchObject({
      message: 'acesso restrito a administradores',
    });
  });
});

describe('useNoveltiesStats / useNoveltiesBySource / useNoveltyHealth', () => {
  it('stats usa a primeira linha da RPC', async () => {
    untypedRpc.mockResolvedValue({ data: [{ total: '2338', vigentes: '267' }], error: null });
    const q = useNoveltiesStats() as unknown as QueryLike<{ total: number }>;
    expect((await q.queryFn()).total).toBe(2338);
    expect(untypedRpc).toHaveBeenCalledWith('fn_novelties_pipeline_stats');
  });

  it('fontes mapeia a lista inteira', async () => {
    untypedRpc.mockResolvedValue({
      data: [{ source: 'XBZ' }, { source: 'SPOT' }],
      error: null,
    });
    const q = useNoveltiesBySource() as unknown as QueryLike<unknown[]>;
    expect(await q.queryFn()).toHaveLength(2);
    expect(untypedRpc).toHaveBeenCalledWith('fn_novelties_by_source');
  });

  it('saude chama a RPC que encapsula vw_novelty_health', async () => {
    untypedRpc.mockResolvedValue({ data: [{ diff: '33' }], error: null });
    const q = useNoveltyHealth() as unknown as QueryLike<{ diff: number }>;
    expect((await q.queryFn()).diff).toBe(33);
    expect(untypedRpc).toHaveBeenCalledWith('fn_novelty_health');
  });
});

describe('useNoveltySetFlags', () => {
  it('envia null no campo que nao foi mexido', async () => {
    untypedRpc.mockResolvedValue({ data: { success: true }, error: null });
    const m = useNoveltySetFlags() as unknown as MutationLike<
      { noveltyId: string; isHighlighted?: boolean },
      unknown
    >;
    await m.mutationFn({ noveltyId: 'n1', isHighlighted: true });
    expect(untypedRpc).toHaveBeenCalledWith('fn_novelty_set_flags', {
      p_novelty_id: 'n1',
      p_is_highlighted: true,
      p_is_active: null,
      p_notes: null,
    });
  });

  it('transforma success:false em erro com a mensagem de negocio', async () => {
    untypedRpc.mockResolvedValue({
      data: {
        success: false,
        error: 'este produto já tem outra novidade ativa; desligue a outra antes de reativar esta',
      },
      error: null,
    });
    const m = useNoveltySetFlags() as unknown as MutationLike<{ noveltyId: string }, unknown>;
    await expect(m.mutationFn({ noveltyId: 'n1' })).rejects.toThrow(/outra novidade ativa/);
  });

  it('invalida lista e contadores depois de gravar', () => {
    const m = useNoveltySetFlags() as unknown as MutationLike<unknown, unknown>;
    m.onSuccess();
    expect(toastSuccess).toHaveBeenCalled();
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['novidades-esteira'] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['novidades-esteira-stats'] });
  });

  it('mostra a mensagem de negócio da RPC como descrição do toast de erro', () => {
    const m = useNoveltySetFlags() as unknown as MutationLike<unknown, unknown>;
    m.onError(new RlsDeniedError('novidade não encontrada'));
    expect(toastError).toHaveBeenCalledWith('Falha ao atualizar a novidade', {
      description: 'novidade não encontrada',
    });
  });

  it('não vaza texto técnico de erro desconhecido no toast', () => {
    const m = useNoveltySetFlags() as unknown as MutationLike<unknown, unknown>;
    m.onError(new Error('relation "product_novelties" does not exist'));
    expect(toastError).toHaveBeenCalledWith('Falha ao atualizar a novidade', {
      description: SAFE_MESSAGES.GENERIC,
    });
  });
});

describe('formatBRL', () => {
  it('formata em real', () => {
    expect(formatBRL(49.9)).toMatch(/R\$\s?49,90/);
  });
});
