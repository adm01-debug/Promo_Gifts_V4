/**
 * Testes — useProductsByTechnique
 *
 * O catálogo leve não traz técnicas no produto, então o filtro "Técnicas" vai
 * ao servidor pela RPC fn_products_by_technique. Invariantes:
 *   - sem técnica selecionada: hasFilter=false, sem chamada à RPC
 *   - chama a RPC com p_tecnicas ordenado (estabilidade de cache)
 *   - devolve Set de product_ids (deduplicado, ignora nulos)
 *   - erro da RPC: expõe `error`, Set vazio e registra no logger (não lança)
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useProductsByTechnique } from '../useProductsByTechnique';

const mocks = vi.hoisted(() => ({
  invokeExternalRpc: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/lib/external-rpc', () => ({
  invokeExternalRpc: (...args: unknown[]) => mocks.invokeExternalRpc(...args),
}));

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), error: mocks.loggerError, warn: vi.fn(), info: vi.fn() },
}));

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => vi.clearAllMocks());

describe('useProductsByTechnique', () => {
  it('sem técnica: hasFilter=false, isLoading=false e não chama a RPC', () => {
    const { result } = renderHook(() => useProductsByTechnique([]), { wrapper: makeWrapper() });
    expect(result.current.hasFilter).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.productIds).toBeInstanceOf(Set);
    expect(result.current.productIds.size).toBe(0);
    expect(mocks.invokeExternalRpc).not.toHaveBeenCalled();
  });

  it('chama fn_products_by_technique com p_tecnicas ordenado', async () => {
    mocks.invokeExternalRpc.mockResolvedValue([]);
    renderHook(() => useProductsByTechnique(['uuid-b', 'uuid-a']), { wrapper: makeWrapper() });
    await waitFor(() => expect(mocks.invokeExternalRpc).toHaveBeenCalled());
    const [rpcName, args] = mocks.invokeExternalRpc.mock.calls[0];
    expect(rpcName).toBe('fn_products_by_technique');
    expect(args).toEqual({ p_tecnicas: ['uuid-a', 'uuid-b'] });
  });

  it('devolve Set de product_ids (dedup, ignora nulos)', async () => {
    mocks.invokeExternalRpc.mockResolvedValue([
      { product_id: 'p1' },
      { product_id: 'p2' },
      { product_id: 'p1' },
      { product_id: null },
    ]);
    const { result } = renderHook(() => useProductsByTechnique(['sublimacao']), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasFilter).toBe(true);
    expect(result.current.productIds.size).toBe(2);
    expect(result.current.productIds.has('p1')).toBe(true);
    expect(result.current.productIds.has('p2')).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('resposta nula da RPC vira Set vazio sem erro', async () => {
    mocks.invokeExternalRpc.mockResolvedValue(null);
    const { result } = renderHook(() => useProductsByTechnique(['laser_fibra']), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.productIds.size).toBe(0);
    expect(result.current.error).toBeNull();
  });

  it('erro da RPC: expõe error, Set vazio e registra no logger', async () => {
    mocks.invokeExternalRpc.mockRejectedValue(new Error('permission denied'));
    const { result } = renderHook(() => useProductsByTechnique(['sublimacao']), {
      wrapper: makeWrapper(),
    });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toBe('permission denied');
    expect(result.current.productIds.size).toBe(0);
    expect(result.current.isLoading).toBe(false);
    expect(mocks.loggerError).toHaveBeenCalledWith(
      '[useProductsByTechnique] falha ao buscar produtos por técnica',
      expect.objectContaining({ techniqueIds: ['sublimacao'] }),
    );
  });
});
