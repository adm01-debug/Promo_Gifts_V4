/**
 * Custo de compra só sai para supervisor+ e só pela RPC com guard de papel.
 *
 * Fixa o contrato da migration 20261207012000:
 *  - vendedor (não supervisor) não dispara a RPC e não recebe custo;
 *  - supervisor+ recebe a série já agregada por data;
 *  - erro da RPC nunca derruba a ficha do produto.
 */
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { rolesLoaded: true, isSupervisorOrAbove: false },
}));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (fn: string, args?: Record<string, unknown>) => h.rpc(fn, args),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => h.auth,
}));

vi.mock('@/lib/telemetry/structuredLogger', () => ({
  createClientLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

import { useStockCostHistory } from '../useStockCostHistory';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return createElement(QueryClientProvider, { client }, children);
}

const PRODUTO = '11111111-1111-1111-1111-111111111111';

describe('useStockCostHistory', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: false };
  });

  it('não chama a RPC quando o usuário não é supervisor+', async () => {
    const { result } = renderHook(() => useStockCostHistory(PRODUTO, 30), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(h.rpc).not.toHaveBeenCalled();
    expect(result.current.disponivel).toBe(false);
    expect(result.current.porData.size).toBe(0);
  });

  it('não chama a RPC sem produto, mesmo para supervisor', async () => {
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: true };

    const { result } = renderHook(() => useStockCostHistory(undefined, 30), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('para supervisor+, manda produto, janela e fornecedor e devolve o Map por data', async () => {
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: true };
    h.rpc.mockResolvedValue({
      data: [
        { summary_date: '2026-12-05', custo_medio_ponderado: '14.31', estoque_total: 11 },
        { summary_date: '2026-12-06', custo_medio_ponderado: 15.5, estoque_total: 988 },
      ],
      error: null,
    });

    const { result } = renderHook(() => useStockCostHistory(PRODUTO, 30, 'forn-1'), { wrapper });

    await waitFor(() => expect(result.current.disponivel).toBe(true));

    expect(h.rpc).toHaveBeenCalledWith('fn_stock_cost_history', {
      p_product_id: PRODUTO,
      p_days: 30,
      p_supplier_id: 'forn-1',
    });
    expect(result.current.porData.get('2026-12-05')).toBe(14.31);
    expect(result.current.porData.get('2026-12-06')).toBe(15.5);
  });

  it('manda p_supplier_id nulo quando nenhum fornecedor foi escolhido', async () => {
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: true };
    h.rpc.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useStockCostHistory(PRODUTO, 90), { wrapper });

    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    expect(h.rpc.mock.calls[0]?.[1]).toMatchObject({ p_days: 90, p_supplier_id: null });
    expect(result.current.disponivel).toBe(false);
  });

  it('erro da RPC não propaga: devolve série vazia', async () => {
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: true };
    h.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    const { result } = renderHook(() => useStockCostHistory(PRODUTO, 30), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isError).toBe(false);
    expect(result.current.disponivel).toBe(false);
  });

  it('descarta linha sem data ou com custo não numérico', async () => {
    h.auth = { rolesLoaded: true, isSupervisorOrAbove: true };
    h.rpc.mockResolvedValue({
      data: [
        { summary_date: '2026-12-06', custo_medio_ponderado: 10 },
        { summary_date: null, custo_medio_ponderado: 20 },
        { summary_date: '2026-12-07', custo_medio_ponderado: 'nao-numero' },
      ],
      error: null,
    });

    const { result } = renderHook(() => useStockCostHistory(PRODUTO, 30), { wrapper });

    await waitFor(() => expect(result.current.disponivel).toBe(true));
    expect(result.current.porData.size).toBe(1);
    expect(result.current.porData.get('2026-12-06')).toBe(10);
  });
});
