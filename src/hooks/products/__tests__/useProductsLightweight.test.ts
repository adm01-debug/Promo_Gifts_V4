/**
 * Testes — useProductsLightweight + mapLightweightToProduct
 *
 * Hook e função de mapeamento da fonte primária do catálogo (15KB).
 *
 * Funções puras testadas sem mocks:
 *   mapLightweightToProduct: 8 invariantes críticas
 *
 * Hook testado com react-query mock:
 *   useProductsLightweight: configuração de cache e retry
 *
 * Bug fixes históricos:
 *   FIX BUG-D (2026-06-18): leaf_category_id preferido sobre category_id
 *   FIX 2026-06-02: shouldRetry para em 4xx (não tenta novamente em Bad Request)
 *   price fallback: sale_price ?? cost_price ?? 0
 *   image fallback: primary_image_url → fallback_url → '/placeholder.svg'
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, useMemo, type ReactNode } from 'react';
import { renderHook, waitFor, act, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';
import type * as Postgrest from '@/lib/db/postgrest';
import { defaultFilters } from '@/components/filters/filter-panel/types';
import {
  CATALOG_PAGE_SIZE,
  mapLightweightToProduct,
  useProductsCatalog,
} from '../useProductsLightweight';
import { catalogNeedsFullScan, useCatalogFullScanPrefetch } from '../useCatalogFullScanPrefetch';
import { useCatalogFiltering } from '../useCatalogFiltering';

vi.mock('@/lib/db/postgrest', async (importOriginal) => ({
  ...(await importOriginal<typeof Postgrest>()),
  dbInvoke: vi.fn(),
}));
vi.mock('@/lib/external-db/products-detail', () => ({
  fetchPromobrindCategories: vi.fn(() => Promise.resolve([])),
}));

// ── Fixture: LightweightProduct mínimo ───────────────────────────────────────
function makeLW(overrides: Record<string, unknown> = {}) {
  return {
    id: 'uuid-001',
    name: 'Caneta Azul Premium',
    sku: 'SKU-001',
    supplier_reference: null,
    sale_price: null,
    cost_price: null,
    primary_image_url: null,
    primary_image_fallback_url: null,
    set_image_url: null,
    stock_quantity: 0,
    brand: null,
    category_id: null,
    main_category_id: null,
    leaf_category_id: null,
    leaf_category_name: null,
    is_active: true,
    short_description: null,
    created_at: null,
    ...overrides,
  };
}

// ── mapLightweightToProduct — função pura ─────────────────────────────────────
describe('mapLightweightToProduct', () => {
  it('retorna id como string mesmo quando input é number', () => {
    const result = mapLightweightToProduct(makeLW({ id: 42 }) as never);
    expect(result.id).toBe('42');
    expect(typeof result.id).toBe('string');
  });

  it('FIX BUG-D: prefere leaf_category_id sobre category_id sobre main_category_id', () => {
    const result = mapLightweightToProduct(
      makeLW({
        leaf_category_id: 'leaf-111',
        category_id: 'cat-222',
        main_category_id: 'main-333',
      }) as never,
    );
    expect(result.category_id).toBe('leaf-111');
  });

  it('FIX BUG-D: usa category_id quando leaf_category_id nulo', () => {
    const result = mapLightweightToProduct(
      makeLW({
        leaf_category_id: null,
        category_id: 'cat-222',
        main_category_id: 'main-333',
      }) as never,
    );
    expect(result.category_id).toBe('cat-222');
  });

  it('price: usa sale_price quando disponivel', () => {
    const result = mapLightweightToProduct(
      makeLW({ sale_price: 19.99, cost_price: 10.0 }) as never,
    );
    expect(result.price).toBe(19.99);
  });

  it('price fallback: usa cost_price quando sale_price e nulo', () => {
    const result = mapLightweightToProduct(makeLW({ sale_price: null, cost_price: 8.5 }) as never);
    expect(result.price).toBe(8.5);
  });

  it('price: retorna 0 quando ambos nulos', () => {
    const result = mapLightweightToProduct(makeLW({ sale_price: null, cost_price: null }) as never);
    expect(result.price).toBe(0);
  });

  it('image_url: usa primary_image_url quando disponivel', () => {
    const result = mapLightweightToProduct(
      makeLW({
        primary_image_url: 'https://cf.net/img1.jpg',
        primary_image_fallback_url: 'https://cdn.net/fallback.jpg',
      }) as never,
    );
    expect(result.image_url).toBe('https://cf.net/img1.jpg');
  });

  it('image_url fallback: usa fallback_url quando primary e nulo', () => {
    const result = mapLightweightToProduct(
      makeLW({
        primary_image_url: null,
        primary_image_fallback_url: 'https://cdn.net/fallback.jpg',
      }) as never,
    );
    expect(result.image_url).toBe('https://cdn.net/fallback.jpg');
  });

  it('image_url: retorna /placeholder.svg quando ambas nulas', () => {
    const result = mapLightweightToProduct(
      makeLW({
        primary_image_url: null,
        primary_image_fallback_url: null,
      }) as never,
    );
    expect(result.image_url).toBe('/placeholder.svg');
  });

  it('set_image_url: null quando nao disponivel', () => {
    const result = mapLightweightToProduct(makeLW({ set_image_url: null }) as never);
    expect(result.set_image_url).toBeNull();
  });

  it('set_image_url: propagado quando disponivel', () => {
    const result = mapLightweightToProduct(
      makeLW({ set_image_url: 'https://cdn/set.jpg' }) as never,
    );
    expect(result.set_image_url).toBe('https://cdn/set.jpg');
  });

  it('is_active: true quando is_active=true', () => {
    const result = mapLightweightToProduct(makeLW({ is_active: true }) as never);
    expect(result.is_active).toBe(true);
  });

  it('is_active: false quando is_active=false', () => {
    const result = mapLightweightToProduct(makeLW({ is_active: false }) as never);
    expect(result.is_active).toBe(false);
  });

  it('leaf_category_name: resolve via mapa de categorias', () => {
    const catMap = new Map([['cat-id', 'Canetas']]);
    const result = mapLightweightToProduct(
      makeLW({ leaf_category_id: 'cat-id', leaf_category_name: null }) as never,
      catMap,
    );
    expect(result.category_name).toBe('Canetas');
  });

  it('leaf_category_name: prefere campo do produto sobre o mapa', () => {
    const catMap = new Map([['cat-id', 'Canetas do mapa']]);
    const result = mapLightweightToProduct(
      makeLW({ leaf_category_id: 'cat-id', leaf_category_name: 'Canetas do produto' }) as never,
      catMap,
    );
    expect(result.category_name).toBe('Canetas do produto');
  });

  it('stock: usa stock_quantity com fallback para 0', () => {
    const r1 = mapLightweightToProduct(makeLW({ stock_quantity: 150 }) as never);
    const r2 = mapLightweightToProduct(makeLW({ stock_quantity: null }) as never);
    expect(r1.stock).toBe(150);
    expect(r2.stock).toBe(0);
  });
});

// ── Catálogo sob demanda (Medallion 4.1) ─────────────────────────────────────
// Catálogo falso de 3 páginas cheias + resto vazio; ids `p-<posição>`.
const TOTAL_ROWS = CATALOG_PAGE_SIZE * 3;
const dbInvokeMock = vi.mocked(dbInvoke);

function catalogPageCalls() {
  return dbInvokeMock.mock.calls.filter(([q]) => q.table === 'products');
}

function useCatalogHarness(colorIds?: Set<string>) {
  const sortBy = 'newest';
  const q = useProductsCatalog({ sortBy });
  const hasColorFilter = colorIds !== undefined;
  useCatalogFullScanPrefetch({
    enabled: catalogNeedsFullScan({ hasClientSideFilter: hasColorFilter, search: '', sortBy }),
    hasNextPage: q.hasNextPage,
    isFetchingNextPage: q.isFetchingNextPage,
    fetchNextPage: q.fetchNextPage,
  });
  const realProducts = useMemo(() => q.data?.pages.flatMap((p) => p.products) ?? [], [q.data]);
  const filtered = useCatalogFiltering({
    realProducts,
    filters: defaultFilters,
    sortBy,
    hasFuzzySearch: false,
    fuzzySearchResults: [],
    hasMaterialFilter: false,
    materialFilteredProductIds: new Set(),
    isLoadingMaterialFilter: false,
    hasCategoryFilter: false,
    categoryFilteredProductIds: new Set(),
    isLoadingCategoryFilter: false,
    hasColorFilter,
    colorFilteredProductIds: colorIds,
    isLoadingColorFilter: false,
  });
  return { q, filtered };
}

function renderCatalog(colorIds?: Set<string>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return renderHook(() => useCatalogHarness(colorIds), { wrapper });
}

describe('catalogNeedsFullScan', () => {
  it('sem filtro, sem busca e ordem do servidor → não percorre o catálogo', () => {
    expect(catalogNeedsFullScan({ hasClientSideFilter: false, search: '', sortBy: 'newest' })).toBe(
      false,
    );
  });

  it('filtro client-side (cor, categoria…) → percorre', () => {
    expect(catalogNeedsFullScan({ hasClientSideFilter: true, search: '', sortBy: 'newest' })).toBe(
      true,
    );
  });

  it('busca ativa → percorre (re-rank fuzzy no cliente)', () => {
    expect(
      catalogNeedsFullScan({ hasClientSideFilter: false, search: 'caneta', sortBy: 'newest' }),
    ).toBe(true);
  });

  it.each(['price-asc', 'price-desc', 'name', 'color-match', 'best-seller-promo'])(
    'ordenação %s (comparador do cliente ≠ ORDER BY) → percorre',
    (sortBy) => {
      expect(catalogNeedsFullScan({ hasClientSideFilter: false, search: '', sortBy })).toBe(true);
    },
  );
});

describe('useProductsCatalog + useCatalogFullScanPrefetch', () => {
  beforeEach(() => {
    dbInvokeMock.mockReset();
    dbInvokeMock.mockImplementation((q) => {
      const offset = q.offset ?? 0;
      const size = Math.max(0, Math.min(CATALOG_PAGE_SIZE, TOTAL_ROWS - offset));
      const records = Array.from({ length: size }, (_, i) => ({
        id: `p-${offset + i}`,
        name: `Produto ${offset + i}`,
        is_active: true,
      }));
      // Latência de rede simulada: a resposta chega num tick posterior, como no browser.
      return new Promise((resolve) => {
        setTimeout(() => resolve({ records, count: q.countMode ? TOTAL_ROWS : null } as never), 5);
      });
    });
    // Prefetch agendado em idle roda no próximo tick — se estivesse ligado, o
    // teste negativo veria as chamadas extras.
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => setTimeout(cb, 0));
    vi.stubGlobal('cancelIdleCallback', (h: ReturnType<typeof setTimeout>) => clearTimeout(h));
  });

  afterEach(() => {
    // Desmonta antes de tirar os stubs: o cleanup do efeito chama cancelIdleCallback.
    cleanup();
    vi.unstubAllGlobals();
  });

  it('(a) abrir sem filtro busca 1 página, não o catálogo inteiro', async () => {
    const { result } = renderCatalog();
    await waitFor(() => expect(result.current.q.data?.pages).toHaveLength(1));
    await act(
      () =>
        new Promise<void>((r) => {
          setTimeout(r, 50);
        }),
    );

    expect(catalogPageCalls()).toHaveLength(1);
    expect(catalogPageCalls()[0][0].offset).toBe(0);
    expect(result.current.q.hasNextPage).toBe(true);
    expect(result.current.filtered).toHaveLength(CATALOG_PAGE_SIZE);
  });

  it('(b) pedir mais busca a próxima página (offset = tamanho da página)', async () => {
    const { result } = renderCatalog();
    await waitFor(() => expect(result.current.q.data?.pages).toHaveLength(1));

    await act(async () => {
      await result.current.q.fetchNextPage();
    });

    await waitFor(() => expect(result.current.filtered).toHaveLength(CATALOG_PAGE_SIZE * 2));
    expect(catalogPageCalls()).toHaveLength(2);
    expect(catalogPageCalls()[1][0].offset).toBe(CATALOG_PAGE_SIZE);
  });

  it('(c) com filtro de cor, produtos de páginas não abertas continuam no resultado', async () => {
    const lastId = `p-${TOTAL_ROWS - 1}`;
    const colorIds = new Set(['p-3', `p-${CATALOG_PAGE_SIZE + 7}`, lastId]);
    const { result } = renderCatalog(colorIds);

    await waitFor(() => expect(result.current.q.data?.pages).toHaveLength(4));
    expect(result.current.q.hasNextPage).toBe(false);

    expect(result.current.filtered.map((p) => p.id).sort()).toEqual([...colorIds].sort());
    // 3 páginas cheias + 1 vazia que confirma o fim.
    expect(catalogPageCalls()).toHaveLength(4);
  });
});
