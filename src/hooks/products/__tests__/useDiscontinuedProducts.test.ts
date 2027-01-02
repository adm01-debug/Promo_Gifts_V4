/**
 * Testes — useDiscontinuedProducts
 *
 * Mocka o CLIENT do Supabase para provar os NOMES dos argumentos enviados ao
 * PostgREST: nome errado = 404 contra a assinatura real das RPCs
 * fn_get_discontinued_products / fn_request_product_deactivation.
 * Payloads abaixo foram capturados do banco de producao (leitura via MCP).
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BULK_DEACTIVATION_MAX,
  useApproveDeactivation,
  useBulkRequestDeactivation,
  useDiscontinuedProducts,
  useDiscontinuedStats,
  useRequestDeactivation,
} from '@/hooks/products/useDiscontinuedProducts';

const mockRpc = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mockRpc },
}));

const STATS_PAYLOAD = {
  total_ativos: 8047,
  total_stock_zero: 1757,
  total_inativos: 413,
  pendentes_aprovacao: 0,
  por_fornecedor: [
    {
      supplier_id: 'd6718a29-e954-4c1b-bd84-03ea24884900',
      supplier_code: 'XBZ',
      supplier_name: 'XBZ Brindes',
      total_ativos: 4468,
      stock_zero: 1015,
      inativos: 385,
      pendentes: 0,
    },
  ],
};

const PAGE_PAYLOAD = {
  limit: 25,
  offset: 0,
  total: 1757,
  items: [
    {
      id: '00fd7cc2-3bf9-46d9-a0c4-8ae0bb47b74b',
      sku: '97094',
      name: 'Bateria portátil em PET 100% reciclado (100% RPET)',
      supplier_code: 'STRICKER',
      supplier_name: 'Spot | Stricker',
      supplier_reference: '97094',
      primary_image_url: 'https://example.test/97094.jpg',
      cost_price: 40.99,
      sale_price: 88.13,
      stock_quantity: 0,
      variants_ativas: 1,
      variants_com_estoque: 0,
      is_active: true,
      is_stockout: true,
      stock_zero_since: '2026-12-06T00:01:05.845541+00:00',
      last_sync_at: '2026-06-08T19:23:38.477054+00:00',
      deactivation_request: null,
    },
  ],
};

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

describe('useDiscontinuedProducts', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('mapeia as estatisticas reais da RPC', async () => {
    mockRpc.mockResolvedValue({ data: STATS_PAYLOAD, error: null });
    const { result } = renderHook(() => useDiscontinuedStats(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledWith('fn_get_discontinued_stats');
    expect(result.current.data?.total_stock_zero).toBe(1757);
    expect(result.current.data?.por_fornecedor[0].supplier_code).toBe('XBZ');
  });

  it('envia os nomes de argumento da assinatura da RPC de listagem', async () => {
    mockRpc.mockResolvedValue({ data: PAGE_PAYLOAD, error: null });
    const { result } = renderHook(
      () =>
        useDiscontinuedProducts({
          supplierCode: 'XBZ',
          search: 'bateria',
          status: 'stock_zero',
          limit: 25,
          offset: 0,
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledWith('fn_get_discontinued_products', {
      p_supplier_code: 'XBZ',
      p_search: 'bateria',
      p_status: 'stock_zero',
      p_limit: 25,
      p_offset: 0,
    });
    expect(result.current.data?.total).toBe(1757);
    expect(result.current.data?.items[0].sku).toBe('97094');
    expect(result.current.data?.items[0].deactivation_request).toBeNull();
  });

  it('mantem o custo vazio (nao zero) para quem nao pode ver custo', async () => {
    mockRpc.mockResolvedValue({
      data: { ...PAGE_PAYLOAD, items: [{ ...PAGE_PAYLOAD.items[0], cost_price: null }] },
      error: null,
    });
    const { result } = renderHook(
      () =>
        useDiscontinuedProducts({
          supplierCode: null,
          search: null,
          status: 'stock_zero',
          limit: 25,
          offset: 0,
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items[0].cost_price).toBeNull();
    expect(result.current.data?.items[0].sale_price).toBe(88.13);
  });

  it('nao quebra quando a RPC devolve payload vazio', async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(
      () =>
        useDiscontinuedProducts({
          supplierCode: null,
          search: null,
          status: 'all',
          limit: 25,
          offset: 0,
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toEqual([]);
    expect(result.current.data?.total).toBe(0);
  });

  it('envia os argumentos da solicitacao de desativacao', async () => {
    mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
    const { result } = renderHook(() => useRequestDeactivation(), { wrapper });
    const res = await result.current.mutateAsync({
      productId: 'abc',
      reason: 'fornecedor descontinuou',
    });
    expect(mockRpc).toHaveBeenCalledWith('fn_request_product_deactivation', {
      p_product_id: 'abc',
      p_reason: 'fornecedor descontinuou',
      p_reason_code: 'manual',
      p_notes: undefined,
    });
    expect(res.ok).toBe(true);
  });

  it('propaga o erro de negocio da RPC de aprovacao sem lancar', async () => {
    mockRpc.mockResolvedValue({
      data: { ok: false, error: 'Acesso negado: requer credencial de administrador ou superior' },
      error: null,
    });
    const { result } = renderHook(() => useApproveDeactivation(), { wrapper });
    const res = await result.current.mutateAsync({ requestId: 'req-1' });
    expect(mockRpc).toHaveBeenCalledWith('fn_approve_product_deactivation', {
      p_request_id: 'req-1',
      p_notes: undefined,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Acesso negado');
  });

  it('envia a lista de ids da solicitacao em massa e le criados/pulados', async () => {
    mockRpc.mockResolvedValue({
      data: { ok: true, criados: 2, pulados: 1, total: 3, request_ids: ['r1', 'r2'] },
      error: null,
    });
    const { result } = renderHook(() => useBulkRequestDeactivation(), { wrapper });
    const res = await result.current.mutateAsync({
      productIds: ['a', 'b', 'c'],
      reason: 'fornecedor retirou a linha',
    });
    expect(mockRpc).toHaveBeenCalledWith('fn_bulk_request_deactivation', {
      p_product_ids: ['a', 'b', 'c'],
      p_reason: 'fornecedor retirou a linha',
      p_reason_code: 'discontinued',
      p_notes: undefined,
    });
    expect(res).toMatchObject({ ok: true, criados: 2, pulados: 1 });
  });

  it('propaga a recusa de negocio da RPC em massa sem lancar', async () => {
    mockRpc.mockResolvedValue({
      data: { ok: false, error: 'Acesso negado: requer credencial de administrador ou superior' },
      error: null,
    });
    const { result } = renderHook(() => useBulkRequestDeactivation(), { wrapper });
    const res = await result.current.mutateAsync({ productIds: ['a'], reason: 'motivo valido' });
    expect(res.ok).toBe(false);
    expect(res.criados).toBe(0);
    expect(res.error).toContain('Acesso negado');
  });

  it('recusa lista vazia ou acima do teto sem chamar o banco', async () => {
    const { result } = renderHook(() => useBulkRequestDeactivation(), { wrapper });
    await expect(
      result.current.mutateAsync({ productIds: [], reason: 'motivo valido' }),
    ).rejects.toThrow();
    const demais = Array.from({ length: BULK_DEACTIVATION_MAX + 1 }, (_, i) => `id-${i}`);
    await expect(
      result.current.mutateAsync({ productIds: demais, reason: 'motivo valido' }),
    ).rejects.toThrow();
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
