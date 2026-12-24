import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));

const { useCompatiblePackagings } = await import('@/hooks/products/useCompatiblePackagings');

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => mocks.rpc.mockReset());

describe('useCompatiblePackagings', () => {
  it('não chama a RPC sem productId nem quando desabilitado', () => {
    renderHook(() => useCompatiblePackagings(undefined), { wrapper });
    renderHook(() => useCompatiblePackagings('p1', { enabled: false }), { wrapper });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('chama fn_find_compatible_packagings com limite padrão 10 e repassa as colunas', async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        {
          packaging_id: 'k1',
          sku: 'CX-1',
          name: 'Caixa 1',
          price: 3.5,
          fit_rating: 'good',
          gap_min_mm: 4,
          same_supplier: false,
          recommended: true,
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useCompatiblePackagings('p1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.rpc).toHaveBeenCalledWith('fn_find_compatible_packagings', {
      p_product_id: 'p1',
      p_limit: 10,
    });
    expect(result.current.data).toEqual([
      {
        packaging_id: 'k1',
        sku: 'CX-1',
        name: 'Caixa 1',
        price: 3.5,
        fit_rating: 'good',
        gap_min_mm: 4,
        same_supplier: false,
        recommended: true,
      },
    ]);
  });

  it('propaga erro da RPC', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('rls') });
    const { result } = renderHook(() => useCompatiblePackagings('p1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
