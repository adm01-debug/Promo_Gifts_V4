import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useProductProperties } from '../useProductProperties';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('useProductProperties', () => {
  it('chama fn_get_product_properties e mapeia as colunas', async () => {
    rpc.mockResolvedValueOnce({
      data: [
        {
          property_code: 'bluetooth',
          property_name: 'Bluetooth',
          property_category: 'feature',
          property_value: null,
          icon_code: 'bluetooth',
          is_thermal: false,
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => useProductProperties('p1'), { wrapper: wrap });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('fn_get_product_properties', { p_product_id: 'p1' });
    expect(result.current.data?.[0]).toMatchObject({
      category: 'feature',
      label: 'Funcionalidades',
      items: [{ code: 'bluetooth', label: 'Bluetooth', iconCode: 'bluetooth', isThermal: false }],
    });
  });

  it('propaga erro da RPC', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: new Error('rls') });
    const { result } = renderHook(() => useProductProperties('p2'), { wrapper: wrap });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('não consulta sem productId', () => {
    rpc.mockClear();
    renderHook(() => useProductProperties(undefined), { wrapper: wrap });
    expect(rpc).not.toHaveBeenCalled();
  });
});
