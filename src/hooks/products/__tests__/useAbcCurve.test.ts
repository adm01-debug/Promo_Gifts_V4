/**
 * Testes — useAbcCurve
 * Mocka o CLIENT do Supabase e confere os nomes dos argumentos da RPC
 * get_abc_curve(p_metric, p_limit), alem do agrupamento A/B/C.
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAbcCurve } from '@/hooks/products/useAbcCurve';

const mockRpc = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mockRpc },
}));

/** Linhas no formato real do retorno da RPC (TABLE), com valores de producao. */
const ROWS = [
  {
    rank_position: 1,
    product_id: 'p1',
    sku: '18645L',
    name: 'Copo térmico 500ml com abridor',
    metric_value: 3485760.08,
    percentage: 0.46,
    cumulative_percentage: 0.46,
    abc_class: 'A',
    stock_quantity: 177032,
    stock_value: 3485760.08,
  },
  {
    rank_position: 2,
    product_id: 'p2',
    sku: '17011F',
    name: 'Garrafa 750ml inox tampa preta',
    metric_value: 3057889.12,
    percentage: 0.41,
    cumulative_percentage: 0.87,
    abc_class: 'A',
    stock_quantity: 157300,
    stock_value: 3057889.12,
  },
  {
    rank_position: 3,
    product_id: 'p3',
    sku: '00708',
    name: 'Caneta base celular',
    metric_value: 1000000,
    percentage: 0.13,
    cumulative_percentage: 90,
    abc_class: 'B',
    stock_quantity: 2171354,
    stock_value: 1000000,
  },
  {
    rank_position: 4,
    product_id: 'p4',
    sku: '03034',
    name: 'Mochila de nylon USB 21L',
    metric_value: 500000,
    percentage: 0.07,
    cumulative_percentage: 99,
    abc_class: 'C',
    stock_quantity: 44446,
    stock_value: 500000,
  },
];

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

describe('useAbcCurve', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('envia p_metric e p_limit com os nomes da assinatura da RPC', async () => {
    mockRpc.mockResolvedValue({ data: ROWS, error: null });
    const { result } = renderHook(() => useAbcCurve('stock_value', 200), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledWith('get_abc_curve', {
      p_metric: 'stock_value',
      p_limit: 200,
    });
  });

  it('agrupa produtos e valor por classe A/B/C', async () => {
    mockRpc.mockResolvedValue({ data: ROWS, error: null });
    const { result } = renderHook(() => useAbcCurve('stock_value'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const t = result.current.data!.totals;
    expect(t.A.produtos).toBe(2);
    expect(t.B.produtos).toBe(1);
    expect(t.C.produtos).toBe(1);
    expect(Math.round(t.A.valor)).toBe(6543649);
    expect(t.A.share + t.B.share + t.C.share).toBeCloseTo(100, 4);
  });

  it('devolve vazio quando a RPC nao retorna linhas', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useAbcCurve('revenue'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.rows).toEqual([]);
    expect(result.current.data?.metricTotal).toBe(0);
  });

  it('propaga erro da RPC', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('column pv.price_1 does not exist') });
    const { result } = renderHook(() => useAbcCurve('stock_value'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
