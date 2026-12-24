import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { useInventoryHealth } from '../useInventoryHealth';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client: qc }, children);
}

const payload = {
  summary: {
    total_products: 8047,
    with_stock: 6290,
    with_stock_pct: 78.2,
    low_stock: 832,
    no_stock: 1757,
    no_stock_pct: 21.8,
  },
  inventory: {
    total_units: 108580444,
    total_value: 751529187.08,
    currency: 'BRL',
    note: 'Valor calculado via VSS cost_price (custo líquido fornecedor)',
  },
  alerts: { critical_low_stock: 832, out_of_stock: 1757 },
  generated_at: '2026-12-06T03:27:38.645457+00:00',
};

beforeEach(() => rpc.mockReset());

describe('useInventoryHealth', () => {
  it('chama a RPC get_inventory_health e devolve o payload', async () => {
    rpc.mockResolvedValue({ data: payload, error: null });
    const { result } = renderHook(() => useInventoryHealth(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('get_inventory_health');
    expect(result.current.data?.summary.no_stock).toBe(1757);
  });

  it('devolve null quando o payload nao tem as tres secoes', async () => {
    rpc.mockResolvedValue({ data: { summary: payload.summary }, error: null });
    const { result } = renderHook(() => useInventoryHealth(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('propaga o erro da RPC em vez de virar vazio', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });
    const { result } = renderHook(() => useInventoryHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
