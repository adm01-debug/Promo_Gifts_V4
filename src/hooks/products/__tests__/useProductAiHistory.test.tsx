import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchAiVersionDiff,
  fetchProductAiHistory,
  useProductAiHistory,
  useProductAiVersionDiff,
} from '@/hooks/products/useProductAiHistory';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

describe('useProductAiHistory', () => {
  beforeEach(() => h.rpc.mockReset());

  it('mapeia as colunas da RPC de historico', async () => {
    h.rpc.mockResolvedValue({
      data: [
        {
          version: 3,
          ai_title: 'T',
          ai_description: 'D',
          model: 'm',
          tokens_used: 10,
          generated_at: '2026-12-01T00:00:00Z',
        },
      ],
      error: null,
    });
    await expect(fetchProductAiHistory('p1')).resolves.toEqual([
      {
        version: 3,
        aiTitle: 'T',
        aiDescription: 'D',
        model: 'm',
        tokensUsed: 10,
        generatedAt: '2026-12-01T00:00:00Z',
      },
    ]);
    expect(h.rpc).toHaveBeenCalledWith('get_product_ai_history', { p_product_id: 'p1' });
  });

  it('propaga erro do banco', async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error('rls') });
    await expect(fetchProductAiHistory('p1')).rejects.toThrow('rls');
  });

  it('nao consulta sem productId', () => {
    const { result } = renderHook(() => useProductAiHistory(undefined), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('compara duas versoes e marca o que difere', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { campo: 'ai_title', versao_a: 'A', versao_b: 'B' },
        { campo: 'model', versao_a: 'm', versao_b: 'm' },
      ],
      error: null,
    });
    await expect(fetchAiVersionDiff('p1', 1, 2)).resolves.toEqual([
      { campo: 'ai_title', versaoA: 'A', versaoB: 'B', differs: true },
      { campo: 'model', versaoA: 'm', versaoB: 'm', differs: false },
    ]);
    expect(h.rpc).toHaveBeenCalledWith('compare_product_ai_versions', {
      p_product_id: 'p1',
      p_version_a: 1,
      p_version_b: 2,
    });
  });

  it('so compara quando as duas versoes existem e sao diferentes', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    const same = renderHook(() => useProductAiVersionDiff('p1', 2, 2), { wrapper });
    const none = renderHook(() => useProductAiVersionDiff('p1', null, 2), { wrapper });
    expect(same.result.current.fetchStatus).toBe('idle');
    expect(none.result.current.fetchStatus).toBe('idle');
    const ok = renderHook(() => useProductAiVersionDiff('p1', 1, 2), { wrapper });
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true));
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
});
