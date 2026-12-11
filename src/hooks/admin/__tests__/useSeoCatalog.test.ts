import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  isCheck,
  mapDashboard,
  mapProduct,
  missingItems,
  normalizeStatusCode,
  toNum,
  useSeoDashboard,
  useSeoProducts,
  type SeoProductRow,
} from '../useSeoCatalog';

const untypedRpc = vi.fn();

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

// So o queryFn importa aqui: useQuery devolve as proprias opcoes.
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
  useMutation: (opts: unknown) => opts,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

type QueryLike<T> = { queryFn: () => Promise<T>; queryKey: unknown[] };

function baseProduct(over: Partial<SeoProductRow> = {}): SeoProductRow {
  return {
    id: 'p1',
    name: 'Caneta metal',
    sku: 'CM-1',
    slug: 'caneta-metal',
    supplierName: 'Só Marcas',
    seoScore: 30,
    seoStatus: '🔴 Ruim',
    statusCode: 'ruim',
    hasMetaTitle: false,
    hasMetaDescription: false,
    hasGoodDescription: false,
    hasSchemaJson: false,
    metaTitleLength: 0,
    metaDescriptionLength: 0,
    descriptionLength: 10,
    imageCount: 0,
    imagesWithAlt: 0,
    lastAuditAt: null,
    totalCount: 779,
    ...over,
  };
}

beforeEach(() => {
  untypedRpc.mockReset();
});

describe('toNum', () => {
  it('converte numeric vindo como string', () => {
    expect(toNum('82.35')).toBe(82.35);
  });
  it('mantem numero', () => {
    expect(toNum(7)).toBe(7);
  });
  it('devolve 0 para nulo, undefined e texto invalido', () => {
    expect(toNum(null)).toBe(0);
    expect(toNum(undefined)).toBe(0);
    expect(toNum('abc')).toBe(0);
  });
});

describe('isCheck', () => {
  it('reconhece o emoji de ok da view', () => {
    expect(isCheck('✅')).toBe(true);
    expect(isCheck('❌')).toBe(false);
    expect(isCheck(null)).toBe(false);
  });
});

describe('normalizeStatusCode', () => {
  it('aceita os 4 codigos da RPC', () => {
    expect(normalizeStatusCode('otimo')).toBe('otimo');
    expect(normalizeStatusCode('BOM')).toBe('bom');
    expect(normalizeStatusCode(' regular ')).toBe('regular');
    expect(normalizeStatusCode('ruim')).toBe('ruim');
  });
  it('cai em outro quando o rotulo nao casa', () => {
    expect(normalizeStatusCode('xpto')).toBe('outro');
    expect(normalizeStatusCode(undefined)).toBe('outro');
  });
});

describe('mapDashboard', () => {
  it('traduz a linha da view', () => {
    const row = mapDashboard({
      entidade: 'produtos',
      total: '8047',
      pct_com_slug: '100.0',
      pct_com_meta_title: '96.4',
      pct_com_meta_description: '96.4',
      pct_com_ai_title: '0.0',
      pct_com_ai_summary: '88.1',
      pct_com_schema_json: '0.0',
      score_medio: '82.35',
      distribuicao_scores: '6167 otimo / 779 ruim',
    });
    expect(row.total).toBe(8047);
    expect(row.scoreMedio).toBe(82.35);
    expect(row.pctMetaTitle).toBe(96.4);
    expect(row.distribuicao).toContain('779 ruim');
  });
  it('nao quebra com linha vazia', () => {
    const row = mapDashboard({});
    expect(row.entidade).toBe('--');
    expect(row.total).toBe(0);
  });
});

describe('mapProduct', () => {
  it('traduz os emoji has_* em boolean', () => {
    const p = mapProduct({
      id: 'abc',
      name: 'Garrafa térmica',
      sku: 'GT-9',
      seo_score: 37,
      seo_status: '🔴 Ruim',
      seo_status_code: 'ruim',
      has_meta_title: '✅',
      has_meta_description: '❌',
      has_good_description: '❌',
      has_schema_json: '❌',
      image_count: '3',
      images_with_alt: '1',
      total_count: '779',
    });
    expect(p.hasMetaTitle).toBe(true);
    expect(p.hasMetaDescription).toBe(false);
    expect(p.imageCount).toBe(3);
    expect(p.statusCode).toBe('ruim');
    expect(p.totalCount).toBe(779);
  });
});

describe('missingItems', () => {
  it('lista o que falta em um produto ruim', () => {
    const faltas = missingItems(baseProduct());
    expect(faltas).toContain('sem meta title');
    expect(faltas).toContain('sem imagem');
    expect(faltas).toContain('sem schema.org');
  });
  it('aponta imagem sem texto alternativo', () => {
    const faltas = missingItems(baseProduct({ imageCount: 5, imagesWithAlt: 2 }));
    expect(faltas).toContain('imagem sem texto alternativo');
    expect(faltas).not.toContain('sem imagem');
  });
  it('nao acusa nada quando o produto esta completo', () => {
    const faltas = missingItems(
      baseProduct({
        hasMetaTitle: true,
        hasMetaDescription: true,
        hasGoodDescription: true,
        hasSchemaJson: true,
        imageCount: 6,
        imagesWithAlt: 6,
      }),
    );
    expect(faltas).toEqual([]);
  });
});

describe('useSeoDashboard', () => {
  it('chama fn_seo_dashboard e mapeia', async () => {
    untypedRpc.mockResolvedValue({ data: [{ entidade: 'produtos', total: 8047 }], error: null });
    const q = useSeoDashboard() as unknown as QueryLike<ReturnType<typeof mapDashboard>[]>;
    const rows = await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_seo_dashboard');
    expect(rows[0].total).toBe(8047);
  });
  it('propaga o erro da RPC', async () => {
    untypedRpc.mockResolvedValue({ data: null, error: new Error('permission denied') });
    const q = useSeoDashboard() as unknown as QueryLike<unknown>;
    await expect(q.queryFn()).rejects.toThrow('permission denied');
  });
});

describe('useSeoProducts', () => {
  it('manda status, busca e paginacao para a RPC', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    const q = useSeoProducts({
      status: 'ruim',
      search: '  caneta ',
      page: 2,
    }) as unknown as QueryLike<unknown>;
    await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_seo_products_status', {
      p_status: 'ruim',
      p_search: 'caneta',
      p_limit: 50,
      p_offset: 100,
    });
  });
  it('manda null quando a busca esta vazia', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    const q = useSeoProducts({
      status: null,
      search: '   ',
      page: 0,
    }) as unknown as QueryLike<unknown>;
    await q.queryFn();
    expect(untypedRpc).toHaveBeenCalledWith('fn_seo_products_status', {
      p_status: null,
      p_search: null,
      p_limit: 50,
      p_offset: 0,
    });
  });
});
