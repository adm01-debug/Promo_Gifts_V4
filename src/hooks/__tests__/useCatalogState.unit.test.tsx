/* eslint-disable @typescript-eslint/require-await */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
// Importa direto do arquivo para evitar carregar o barrel @/hooks/products
// (cuja transitive deps explodiam o worker de memória — Supabase clients +
// queries + adapters). O test só precisa do hook que está sendo testado.
import { useCatalogState } from '@/hooks/products/useCatalogState';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';

// Cada dependência é mockada pelo caminho que o hook realmente importa. Mockar o barrel
// @/hooks/products não interceptava nada e o worker estourava de memória.
// Referências estáveis: objeto novo a cada render faria os efeitos do hook rodarem sem parar.
const {
  vazio,
  porFiltro,
  mapa,
  lista,
  catalogo,
  busca,
  difusa,
  produtos,
  favorito,
  preferencias,
  analise,
} = vi.hoisted(() => {
  const semDados = { data: undefined, isLoading: false };
  const semFiltro = { productIds: [], hasFilter: false, isLoading: false };
  const comMapa = { data: new Map() };
  const comLista = { data: [] };
  const paginas = {
    data: { pages: [{ products: [], totalEstimate: 0 }] },
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    fetchNextPage: () => undefined,
    refetch: () => undefined,
  };
  const nada = () => undefined;
  const historico = {
    suggestions: [],
    quickSuggestions: [],
    history: [],
    addToHistory: nada,
    clearHistory: nada,
  };
  const semBusca = { results: [], hasSearch: false };
  const contexto = { products: [], registerProducts: nada, getProductById: nada };
  const atalho = { handleFavoriteClick: nada, defaultList: null, addToList: nada };
  const prefs = { preferences: null, updatePreferences: nada };
  const eventos = { trackSearch: nada, trackSort: nada };
  return {
    preferencias: () => prefs,
    analise: () => eventos,
    busca: () => historico,
    difusa: () => semBusca,
    produtos: () => contexto,
    favorito: () => atalho,
    vazio: () => semDados,
    porFiltro: () => semFiltro,
    mapa: () => comMapa,
    lista: () => comLista,
    catalogo: () => paginas,
  };
});
vi.mock('@/hooks/products/useCatalogRealStats', () => ({ useCatalogRealStats: () => vazio() }));
vi.mock('@/hooks/products/useColorEnrichment', () => ({
  useColorEnrichment: mapa,
}));
vi.mock('@/hooks/products/useExternalCategoriesQuery', () => ({
  useExternalCategoriesQuery: lista,
}));
vi.mock('@/hooks/products/useProductFuzzySearch', () => ({ useProductFuzzySearch: difusa }));
vi.mock('@/hooks/products/useProductsByCategory', () => ({
  useProductsByCategory: () => porFiltro(),
}));
vi.mock('@/hooks/products/useProductsByMaterial', () => ({
  useProductsByMaterial: () => porFiltro(),
}));
vi.mock('@/hooks/products/useProductsByColor', () => ({ useProductsByColor: () => porFiltro() }));
vi.mock('@/hooks/products/useProductsByMetadata', () => ({
  useProductsByMetadata: () => porFiltro(),
}));
vi.mock('@/hooks/products/useProductsBySize', () => ({ useProductsBySize: () => porFiltro() }));
vi.mock('@/hooks/products/useProductsByTechnique', () => ({
  useProductsByTechnique: () => porFiltro(),
}));
vi.mock('@/hooks/products/useProductsLightweight', () => ({ useProductsCatalog: catalogo }));
vi.mock('@/hooks/products/useCatalogFullScanPrefetch', () => ({
  catalogNeedsFullScan: () => false,
  useCatalogFullScanPrefetch: () => ({}),
}));
vi.mock('@/hooks/products/useSupplierSalesRanking', () => ({
  useSupplierSalesRanking: mapa,
}));
vi.mock('@/hooks/products/useCatalogFavoriteHandlers', () => ({
  useCatalogFavoriteHandlers: () => ({
    favoritePicker: null,
    handleFavoriteProduct: vi.fn(),
    handleFavoriteAdd: vi.fn(),
    handleFavoriteProductRef: { current: vi.fn() },
  }),
}));
vi.mock('@/hooks/products/useCatalogFiltering', () => ({
  useCatalogFiltering: (args: { realProducts?: unknown[] }) => args.realProducts ?? [],
}));
vi.mock('@/hooks/products/useCatalogPreferences', () => ({
  useCatalogPreferences: preferencias,
}));
vi.mock('@/hooks/products/useProductAnalytics', () => ({
  useProductAnalytics: analise,
}));
vi.mock('@/contexts/ProductsContext', () => ({ useProductsContext: produtos }));
vi.mock('@/hooks/common/useDebounce', () => ({ useDebounce: <T,>(value: T) => value }));
vi.mock('@/hooks/common/useSearch', () => ({ useSearch: busca }));
vi.mock('@/hooks/favorites', () => ({ useFavoriteQuickAdd: favorito }));
vi.mock('@/hooks/intelligence/usePromoSalesRanking', () => ({
  usePromoSalesRanking: mapa,
}));
vi.mock('@/hooks/intelligence/usePromoSales90dByProduct', () => ({
  usePromoSales90dByProduct: mapa,
}));

// Mock Supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn(),
    })),
    functions: {
      invoke: vi.fn(),
    },
  },
  SUPABASE_URL: 'https://placeholder.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'placeholder-key',
}));

// Mock IntersectionObserver
global.IntersectionObserver = class IntersectionObserver {
  readonly root: Document | Element | null = null;
  readonly rootMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];
  disconnect() {}
  observe() {}
  unobserve() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
} as unknown as typeof IntersectionObserver;

describe('useCatalogState', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    vi.clearAllMocks();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  );

  it('should initialize with default values', () => {
    const { result } = renderHook(() => useCatalogState(), { wrapper });

    expect(result.current.searchQuery).toBe('');
    expect(result.current.viewMode).toBe('grid');
    expect(result.current.activeFiltersCount).toBe(0);
    expect(result.current.paginatedProducts).toEqual([]);
  });

  it('should update search query correctly', async () => {
    const { result } = renderHook(() => useCatalogState(), { wrapper });

    // eslint-disable-next-line @typescript-eslint/require-await
    await act(async () => {
      result.current.handleSearch('test search');
    });

    expect(result.current.searchQuery).toBe('test search');
  });

  it('should reset filters correctly', async () => {
    const { result } = renderHook(() => useCatalogState(), { wrapper });

    // eslint-disable-next-line @typescript-eslint/require-await
    await act(async () => {
      result.current.setFilters({
        ...result.current.filters,
        inStock: true,
        categories: ['123'],
      });
    });

    // categories is an array of strings in FilterState
    expect(result.current.activeFiltersCount).toBe(2); // inStock + 1 category

    // eslint-disable-next-line @typescript-eslint/require-await
    await act(async () => {
      result.current.resetFilters();
    });

    expect(result.current.activeFiltersCount).toBe(0);
    expect(result.current.searchQuery).toBe('');
  });
});
