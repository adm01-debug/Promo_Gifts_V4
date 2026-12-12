import { beforeEach, describe, expect, it, vi } from 'vitest';

const runInBackground = vi.fn();
const upsertRemote = vi.fn();
const deleteRemote = vi.fn();
const clearRemote = vi.fn();

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/services/recentlyViewedSync', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/services/recentlyViewedSync');
  return {
    ...actual,
    runInBackground: (op: (u: string) => Promise<void>, label: string) => {
      runInBackground(label);
      void op('u1');
    },
    upsertRemoteRecentlyViewed: (...a: unknown[]) => upsertRemote(...a),
    deleteRemoteRecentlyViewed: (...a: unknown[]) => deleteRemote(...a),
    clearRemoteRecentlyViewed: (...a: unknown[]) => clearRemote(...a),
  };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { useRecentlyViewedStore } from '../useRecentlyViewedStore';

describe('useRecentlyViewedStore + sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useRecentlyViewedStore.setState({ items: [], itemCount: 0 });
  });

  it('addToRecentlyViewed grava local e faz upsert remoto do par', () => {
    useRecentlyViewedStore.getState().addToRecentlyViewed('p1');
    const { items } = useRecentlyViewedStore.getState();
    expect(items.map((i) => i.productId)).toEqual(['p1']);
    expect(upsertRemote).toHaveBeenCalledWith('u1', [
      { productId: 'p1', viewedAt: items[0].viewedAt },
    ]);
  });

  it('remove e limpar replicam o DELETE por dono', () => {
    useRecentlyViewedStore.setState({
      items: [{ productId: 'p1', viewedAt: '2026-12-01T10:00:00Z' }],
      itemCount: 1,
    });
    useRecentlyViewedStore.getState().removeFromRecentlyViewed('p1');
    expect(deleteRemote).toHaveBeenCalledWith('u1', 'p1');
    useRecentlyViewedStore.getState().clearRecentlyViewed();
    expect(clearRemote).toHaveBeenCalledWith('u1');
    expect(useRecentlyViewedStore.getState().itemCount).toBe(0);
  });

  it('mergeRemote mescla por viewedAt, limita a 10 e persiste em localStorage', () => {
    useRecentlyViewedStore.setState({
      items: [{ productId: 'local', viewedAt: '2026-12-01T10:00:00Z' }],
      itemCount: 1,
    });
    const remote = Array.from({ length: 12 }, (_, i) => ({
      productId: `r${i}`,
      viewedAt: `2026-12-02T10:${String(i).padStart(2, '0')}:00Z`,
    }));
    useRecentlyViewedStore.getState().mergeRemote(remote);
    const { items, itemCount } = useRecentlyViewedStore.getState();
    expect(itemCount).toBe(10);
    expect(items[0].productId).toBe('r11');
    expect(items.some((i) => i.productId === 'local')).toBe(false);
    expect(JSON.parse(localStorage.getItem('recently-viewed-products') ?? '[]')).toHaveLength(10);
  });

  it('sem usuário (offline) o fluxo local continua funcionando', () => {
    upsertRemote.mockRejectedValue(new Error('offline'));
    useRecentlyViewedStore.getState().addToRecentlyViewed('p9');
    expect(useRecentlyViewedStore.getState().itemCount).toBe(1);
  });
});
