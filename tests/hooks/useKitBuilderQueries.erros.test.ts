/** Catálogo do kit: recusa de acesso aparece como erro, e produto desativado some na recarga. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKitBuilderQueries } from '@/hooks/kit-builder/useKitBuilderQueries';
import { dbInvoke } from '@/lib/db/postgrest';

vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn() }));
vi.mock('@/lib/kit-builder/allowed-variants', () => ({
  fetchAllowedVariantsByProduct: async () => ({}),
  withAllowedVariants: (item: unknown) => item,
}));
vi.mock('@/hooks/kit-builder/useKitStockValidation', () => ({
  fetchKitStockVariants: async () => [],
  evaluateKitStock: () => ({ stockByProduct: new Map(), unknownProductIds: new Set() }),
}));

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } }) },
    children,
  );

const produto = (id: string) => ({
  id,
  name: `Produto ${id}`,
  sku: id,
  sale_price: 7.99,
  width_cm: 5,
  height_cm: 5,
  length_cm: 5,
});

describe('useKitBuilderQueries — falhas e catálogo que muda', () => {
  beforeEach(() => {
    vi.mocked(dbInvoke).mockReset();
  });

  it.each([
    ['401', 'JWT expired'],
    ['403', 'permission denied for view v_products_public'],
  ])('erro %s vira mensagem de erro, não catálogo vazio silencioso', async (_status, mensagem) => {
    vi.mocked(dbInvoke).mockRejectedValue(new Error(mensagem));
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });
    await waitFor(() => expect(result.current.itemError).toBe(mensagem));
    expect(result.current.boxError).toBe(mensagem);
    expect(result.current.availableItems).toEqual([]);
  });

  it('só pede produto ativo, e o que foi desativado sai na recarga', async () => {
    let ativos = [produto('a'), produto('b')];
    vi.mocked(dbInvoke).mockImplementation((async (args: { filters: Record<string, unknown> }) => {
      const records = args.filters.product_type === 'packaging' ? [] : ativos;
      return { records, count: records.length };
    }) as typeof dbInvoke);
    const { result } = renderHook(() => useKitBuilderQueries(), { wrapper });
    await waitFor(() => expect(result.current.availableItems.map((i) => i.id)).toEqual(['a', 'b']));
    for (const [args] of vi.mocked(dbInvoke).mock.calls) {
      expect(args.filters).toMatchObject({ active: true });
    }

    ativos = [produto('a')];
    await act(async () => {
      await result.current.refetchItems();
    });
    await waitFor(() => expect(result.current.availableItems.map((i) => i.id)).toEqual(['a']));
  });
});
