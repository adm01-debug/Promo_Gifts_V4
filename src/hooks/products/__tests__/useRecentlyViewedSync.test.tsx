import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const useAuth = vi.fn();
const fetchRemote = vi.fn();
const upsertRemote = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => useAuth() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/services/recentlyViewedSync', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/services/recentlyViewedSync');
  return {
    ...actual,
    fetchRemoteRecentlyViewed: (...a: unknown[]) => fetchRemote(...a),
    upsertRemoteRecentlyViewed: (...a: unknown[]) => upsertRemote(...a),
  };
});

import { useRecentlyViewedStore } from '@/stores/useRecentlyViewedStore';
import { useRecentlyViewedSync } from '../useRecentlyViewedSync';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useRecentlyViewedSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useRecentlyViewedStore.setState({
      items: [{ productId: 'local', viewedAt: '2026-12-03T10:00:00Z' }],
      itemCount: 1,
    });
    upsertRemote.mockResolvedValue(undefined);
  });

  it('sem usuário não consulta o servidor', () => {
    useAuth.mockReturnValue({ user: null });
    renderHook(() => useRecentlyViewedSync(), { wrapper: wrapper() });
    expect(fetchRemote).not.toHaveBeenCalled();
    expect(useRecentlyViewedStore.getState().itemCount).toBe(1);
  });

  it('com usuário mescla remoto + local e envia ao servidor só o que era local', async () => {
    useAuth.mockReturnValue({ user: { id: 'u1' } });
    fetchRemote.mockResolvedValue([{ productId: 'remote', viewedAt: '2026-12-04T10:00:00Z' }]);
    renderHook(() => useRecentlyViewedSync(), { wrapper: wrapper() });
    await waitFor(() => expect(upsertRemote).toHaveBeenCalled());
    expect(fetchRemote).toHaveBeenCalledWith('u1', 10);
    expect(useRecentlyViewedStore.getState().items.map((i) => i.productId)).toEqual([
      'remote',
      'local',
    ]);
    expect(upsertRemote).toHaveBeenCalledWith('u1', [
      { productId: 'local', viewedAt: '2026-12-03T10:00:00Z' },
    ]);
  });

  it('erro do servidor não mexe no histórico local', async () => {
    useAuth.mockReturnValue({ user: { id: 'u1' } });
    fetchRemote.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useRecentlyViewedSync(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(useRecentlyViewedStore.getState().itemCount).toBe(1);
  });
});
