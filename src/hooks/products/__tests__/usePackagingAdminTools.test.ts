import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  untypedRpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => mocks.untypedRpc(...args),
}));

const {
  parseDiscoverResult,
  useBestPackagingPrice,
  useDiscoverPackagings,
  useProductsByPackingClass,
} = await import('@/hooks/products/usePackagingAdminTools');

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client }, children);
}

const ARGS = { minFitRating: 'good', configType: 'default', onlyMissing: true } as const;

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.untypedRpc.mockReset();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});

describe('parseDiscoverResult', () => {
  it('lê inserted, ranked e limits_mm do jsonb', () => {
    expect(
      parseDiscoverResult({
        inserted: 12,
        ranked: 5,
        limits_mm: { min: 2, tight: 5, good: 15, max: 50 },
      }),
    ).toEqual({ inserted: 12, ranked: 5, limits_mm: { min: 2, tight: 5, good: 15, max: 50 } });
  });
  it('retorno vazio vira zeros', () => {
    expect(parseDiscoverResult(null)).toEqual({ inserted: 0, ranked: 0, limits_mm: null });
  });
});

describe('useProductsByPackingClass', () => {
  it('converte bigint/numeric em número', async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ packing_type: 'commercial', total: '6130', percentage: '76.2' }],
      error: null,
    });
    const { result } = renderHook(() => useProductsByPackingClass(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_count_products_by_packing');
    expect(result.current.data).toEqual([
      { packing_type: 'commercial', total: 6130, percentage: 76.2 },
    ]);
  });
});

describe('useBestPackagingPrice', () => {
  it('só consulta com embalagem e quantidade válidas', () => {
    renderHook(() => useBestPackagingPrice(null, 100), { wrapper });
    renderHook(() => useBestPackagingPrice('e1', 0), { wrapper });
    renderHook(() => useBestPackagingPrice('e1', 100, false), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('chama fn_best_packaging_price e devolve a lista', async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        {
          supplier_id: 's1',
          supplier_name: 'Forn A',
          unit_price: '1.5',
          total_price: '150',
          lead_time_days: 7,
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useBestPackagingPrice('e1', 100), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_best_packaging_price', {
      p_packaging_id: 'e1',
      p_quantity: 100,
    });
    expect(result.current.data?.[0]).toMatchObject({
      unit_price: 1.5,
      total_price: 150,
      lead_time_days: 7,
    });
  });

  it('lista vazia quando nenhum fornecedor atende', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useBestPackagingPrice('e1', 100), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});

describe('useDiscoverPackagings', () => {
  it('envia parâmetros e invalida cobertura/lacunas ao concluir', async () => {
    mocks.untypedRpc.mockResolvedValue({
      data: { inserted: 3, ranked: 2, limits_mm: { min: 2, tight: 5, good: 15, max: 50 } },
      error: null,
    });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useDiscoverPackagings(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        minFitRating: 'good',
        configType: 'fragile',
        onlyMissing: false,
      });
    });
    expect(mocks.untypedRpc).toHaveBeenCalledWith('fn_admin_discover_packagings', {
      p_min_fit_rating: 'good',
      p_config_type: 'fragile',
      p_only_missing: false,
    });
    const chaves = invalidate.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey[0]);
    expect(chaves).toEqual(
      expect.arrayContaining(['packaging-coverage', 'packaging-gaps', 'compatible-packagings']),
    );
  });

  it('retorno zero é sucesso', async () => {
    mocks.untypedRpc.mockResolvedValue({ data: { inserted: 0, ranked: 0 }, error: null });
    const { result } = renderHook(() => useDiscoverPackagings(), { wrapper });
    await act(async () => {
      const r = await result.current.mutateAsync(ARGS);
      expect(r.inserted).toBe(0);
    });
  });

  it('42501 (sem papel admin) rejeita a mutação', async () => {
    mocks.untypedRpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'forbidden' },
    });
    const { result } = renderHook(() => useDiscoverPackagings(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(ARGS)).rejects.toMatchObject({ code: '42501' });
    });
  });
});
