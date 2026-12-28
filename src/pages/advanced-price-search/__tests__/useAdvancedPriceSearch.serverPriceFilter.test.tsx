import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAdvancedPriceSearch, PRICE_SEARCH_LIMIT } from '../useAdvancedPriceSearch';
import { DEFAULT_FILTERS } from '../types';
import type { Product, ProductFilters } from '@/types/product-catalog';

const emptyProducts = () => ({ data: [] as Product[], isLoading: false });
const useProductsMock =
  vi.fn<(filters?: ProductFilters) => { data: Product[]; isLoading: boolean }>(emptyProducts);

vi.mock('@/hooks/products', () => ({
  useProducts: (filters?: ProductFilters) => useProductsMock(filters),
}));
vi.mock('@/hooks/intelligence', () => ({
  useExternalTechniques: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/lib/external-db', () => ({
  fetchPromobrindPriceTables: () => Promise.resolve([]),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [], isLoading: false }),
}));

const lastFilters = () => useProductsMock.mock.calls.at(-1)?.[0];

describe('useAdvancedPriceSearch — faixa de preço no servidor', () => {
  beforeEach(() => {
    sessionStorage.clear();
    useProductsMock.mockReset();
    useProductsMock.mockImplementation(emptyProducts);
  });

  it('envia o teto padrão ao servidor e não envia piso quando o preço inclui personalização', () => {
    renderHook(() => useAdvancedPriceSearch());
    expect(lastFilters()).toEqual({
      search: undefined,
      limit: PRICE_SEARCH_LIMIT,
      maxPrice: 100,
      minPrice: undefined,
      serverFilters: { sale_price: { op: 'between', value: [null, 100] } },
    });
  });

  it('envia piso e teto ao servidor no modo sem personalização', () => {
    const { result } = renderHook(() => useAdvancedPriceSearch());
    act(() => {
      result.current.setFilters((prev) => ({
        ...prev,
        priceType: 'without_personalization',
        priceRange: [5, 50],
      }));
    });
    act(() => result.current.runSearch());
    expect(lastFilters()).toMatchObject({
      maxPrice: 50,
      minPrice: 5,
      serverFilters: { sale_price: { op: 'between', value: [5, 50] } },
    });
  });

  it('envia só o teto no modo com personalização, porque o piso descartaria itens válidos', () => {
    const { result } = renderHook(() => useAdvancedPriceSearch());
    act(() => {
      result.current.setFilters((prev) => ({ ...prev, priceRange: [5, 50] }));
    });
    act(() => result.current.runSearch());
    expect(lastFilters()).toMatchObject({
      maxPrice: 50,
      minPrice: undefined,
      serverFilters: { sale_price: { op: 'between', value: [null, 50] } },
    });
  });

  it('não restringe o servidor quando a faixa é zero a zero', () => {
    const { result } = renderHook(() => useAdvancedPriceSearch());
    act(() => {
      result.current.setFilters((prev) => ({ ...prev, priceRange: [0, 0] }));
    });
    act(() => result.current.runSearch());
    expect(lastFilters()).toMatchObject({
      maxPrice: undefined,
      minPrice: undefined,
      serverFilters: undefined,
    });
  });

  it('mantém a consulta estável enquanto o usuário digita a faixa (só muda no clique de Buscar)', () => {
    const { result } = renderHook(() => useAdvancedPriceSearch());
    const before = lastFilters();
    act(() => {
      result.current.setFilters((prev) => ({ ...prev, priceRange: [1, 37] }));
    });
    // Referência estável = a chave do React Query não muda e não há refetch.
    expect(lastFilters()).toBe(before);
    expect(lastFilters()).toMatchObject({ maxPrice: 100 });
  });

  it('depois de recarregar, volta com os filtros e a busca feita', () => {
    const antes = renderHook(() => useAdvancedPriceSearch());
    act(() => {
      antes.result.current.setFilters((prev) => ({
        ...prev,
        searchQuery: 'caneta',
        priceRange: [0, 15],
      }));
    });
    act(() => antes.result.current.runSearch());
    antes.unmount();

    const { result } = renderHook(() => useAdvancedPriceSearch());

    expect(result.current.isSearching).toBe(true);
    expect(result.current.filters.searchQuery).toBe('caneta');
    expect(lastFilters()).toMatchObject({ search: 'caneta', maxPrice: 15 });
  });

  it('avisa truncamento quando o limite de itens é atingido', () => {
    useProductsMock.mockReturnValue({
      data: Array.from({ length: PRICE_SEARCH_LIMIT }, (_, i) => ({
        id: String(i),
        name: `p${i}`,
      })) as unknown as Product[],
      isLoading: false,
    });
    const { result } = renderHook(() => useAdvancedPriceSearch());
    expect(result.current.resultsTruncated).toBe(true);
  });

  it('não avisa truncamento com catálogo abaixo do limite', () => {
    const { result } = renderHook(() => useAdvancedPriceSearch());
    expect(result.current.resultsTruncated).toBe(false);
    expect(DEFAULT_FILTERS.priceRange).toEqual([0, 100]);
  });
});
