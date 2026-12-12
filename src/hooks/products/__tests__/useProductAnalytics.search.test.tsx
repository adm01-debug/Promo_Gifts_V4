/**
 * trackSearch grava busca pela RPC fn_log_search_analytics, nao por insert direto.
 *
 * O insert direto em `search_analytics` pulava a funcao e deixava
 * `user_search_history` (historico pessoal de busca) permanentemente vazia: a RPC
 * e a unica coisa no banco que faz o upsert nessa tabela. Ela tambem aplica
 * debounce por termo+usuario e sanitiza `results_count` (>2000 vira o sentinel -1
 * que as consultas de BI ja filtram).
 */
import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(() => Promise.resolve({ data: true, error: null })),
  insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
  warn: vi.fn(),
  userId: 'seller-1' as string | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: h.rpc,
    from: () => ({ insert: h.insert }),
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.userId ? { id: h.userId } : null }),
}));

vi.mock('@/lib/logger', () => ({
  logger: { warn: h.warn, error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { useProductAnalytics } from '../useProductAnalytics';

describe('useProductAnalytics.trackSearch', () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.insert.mockClear();
    h.warn.mockClear();
    h.userId = 'seller-1';
    h.rpc.mockImplementation(() => Promise.resolve({ data: true, error: null }));
  });

  it('chama fn_log_search_analytics com termo, contagem e contexto', async () => {
    const { result } = renderHook(() => useProductAnalytics());
    await act(async () => {
      await result.current.trackSearch({ searchTerm: ' Caneca Azul ', resultsCount: 12 });
    });
    expect(h.rpc).toHaveBeenCalledWith('fn_log_search_analytics', {
      p_search_term: ' Caneca Azul ',
      p_results_count: 12,
      p_search_context: 'catalog',
    });
  });

  it('nao faz mais insert direto em search_analytics', async () => {
    const { result } = renderHook(() => useProductAnalytics());
    await act(async () => {
      await result.current.trackSearch({ searchTerm: 'caneca', resultsCount: 1 });
    });
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('sem usuario logado nao grava nada', async () => {
    h.userId = null;
    const { result } = renderHook(() => useProductAnalytics());
    await act(async () => {
      await result.current.trackSearch({ searchTerm: 'caneca', resultsCount: 1 });
    });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('termo em branco nao grava nada', async () => {
    const { result } = renderHook(() => useProductAnalytics());
    await act(async () => {
      await result.current.trackSearch({ searchTerm: '   ', resultsCount: 0 });
    });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('erro do banco vira warn e nao estoura', async () => {
    h.rpc.mockImplementation(() =>
      Promise.resolve({ data: null, error: { message: 'permissao negada' } }),
    );
    const { result } = renderHook(() => useProductAnalytics());
    await act(async () => {
      await result.current.trackSearch({ searchTerm: 'caneca', resultsCount: 1 });
    });
    expect(h.warn).toHaveBeenCalledWith(
      '[analytics] trackSearch rpc failed',
      expect.objectContaining({ message: 'permissao negada' }),
    );
  });
});
