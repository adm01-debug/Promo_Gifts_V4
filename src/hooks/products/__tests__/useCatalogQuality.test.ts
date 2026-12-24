import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { useCatalogQuality } from '../useCatalogQuality';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => rpc.mockReset());

describe('useCatalogQuality', () => {
  it('chama fn_products_quality_dashboard e devolve o payload', async () => {
    rpc.mockResolvedValue({
      data: {
        totais: { total: 8481, ativos: 8047, inativos: 434, is_deleted: 0 },
        cobertura_pct: { image: 93.3, dimensions: 74.0 },
        estoque: { com: 6290, ruptura: 1757, avg_qty: 17264 },
        ai_queue: { done: 7221, pending: 789, error: 0 },
        nome_grade: { A: 8460 },
        seo: { sem_meta: 0, sem_slug: 0 },
        por_fornecedor: [{ supplier: 'XBZ Brindes', total: 4853, ativos: 4468 }],
        snapshot_at: '2026-12-06T03:29:48.479621+00:00',
      },
      error: null,
    });
    const { result } = renderHook(() => useCatalogQuality(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('fn_products_quality_dashboard');
    expect(result.current.data?.cobertura_pct.dimensions).toBe(74.0);
  });

  it('preenche com padrao seguro as secoes opcionais ausentes', async () => {
    rpc.mockResolvedValue({
      data: { totais: { total: 1, ativos: 1, inativos: 0, is_deleted: 0 }, cobertura_pct: {} },
      error: null,
    });
    const { result } = renderHook(() => useCatalogQuality(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.por_fornecedor).toEqual([]);
    expect(result.current.data?.ai_queue).toEqual({ done: 0, pending: 0, error: 0 });
  });

  it('devolve null quando falta totais ou cobertura_pct', async () => {
    rpc.mockResolvedValue({ data: { estoque: { com: 1, ruptura: 0, avg_qty: 1 } }, error: null });
    const { result } = renderHook(() => useCatalogQuality(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('propaga erro da RPC em vez de virar vazio', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('forbidden') });
    const { result } = renderHook(() => useCatalogQuality(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
