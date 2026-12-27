/** `clearSingleFilter`: o X de cada chip do Super Filtro limpa só (e tudo) o que o chip mostra. */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as React from 'react';
import { useFiltersPageState } from '../useFiltersPageState';

vi.mock('@/hooks/products/useProductsLightweight', () => ({
  useProductsCatalog: () => ({
    data: { pages: [{ products: [], totalEstimate: 0 }] },
    isLoading: false,
    hasNextPage: false,
    fetchNextPage: vi.fn(),
    isFetchingNextPage: false,
  }),
}));

vi.mock('@/hooks/products/useProductsByCategory', () => ({
  useProductsByCategory: () => ({ productIds: new Set(), hasFilter: false, isLoading: false }),
}));
vi.mock('@/hooks/products/useProductsByColor', () => ({
  useProductsByColor: () => ({ productIds: new Set(), hasFilter: false, isLoading: false }),
}));
vi.mock('@/hooks/products/useProductsByMaterial', () => ({
  useProductsByMaterial: () => ({ productIds: new Set(), hasFilter: false, isLoading: false }),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>{children}</BrowserRouter>
  </QueryClientProvider>
);

describe('useFiltersPageState — clearSingleFilter', () => {
  const abrir = () => {
    const { result } = renderHook(() => useFiltersPageState(), { wrapper });
    act(() => {
      result.current.setFilters({
        ...result.current.filters,
        colors: ['azul'],
        colorGroups: ['frias'],
        materiais: ['metal'],
        materialGroups: ['metais'],
        ramosAtividade: ['saude'],
        segmentosAtividade: ['clinicas'],
        priceRange: [10, 50],
        search: 'caneta',
        minStock: 100,
      });
    });
    return result;
  };

  it('Ramos limpa ramos e segmentos e preserva o resto', () => {
    const result = abrir();
    act(() => result.current.clearSingleFilter('ramosAtividade'));
    expect(result.current.filters.ramosAtividade).toEqual([]);
    expect(result.current.filters.segmentosAtividade).toEqual([]);
    expect(result.current.filters.colors).toEqual(['azul']);
    expect(result.current.filters.search).toBe('caneta');
  });

  it('Cores e Materiais limpam os grupos junto', () => {
    const result = abrir();
    act(() => result.current.clearSingleFilter('colors'));
    expect(result.current.filters.colors).toEqual([]);
    expect(result.current.filters.colorGroups).toEqual([]);
    act(() => result.current.clearSingleFilter('materiais'));
    expect(result.current.filters.materiais).toEqual([]);
    expect(result.current.filters.materialGroups).toEqual([]);
  });

  it('preço, busca e estoque voltam ao neutro do próprio tipo', () => {
    const result = abrir();
    act(() => result.current.clearSingleFilter('priceRange'));
    act(() => result.current.clearSingleFilter('search'));
    act(() => result.current.clearSingleFilter('minStock'));
    expect(result.current.filters.priceRange).toEqual([0, 9999]);
    expect(result.current.filters.search).toBe('');
    expect(result.current.filters.minStock).toBe(0);
  });
});
