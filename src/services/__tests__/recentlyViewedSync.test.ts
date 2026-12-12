import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.fn();
const del = vi.fn();
const getSession = vi.fn();
const selectChain = {
  eq: vi.fn(),
  order: vi.fn(),
  limit: vi.fn(),
};
const deleteChain = { eq: vi.fn() };

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: (...a: unknown[]) => getSession(...a) },
    from: vi.fn(() => ({
      select: vi.fn(() => selectChain),
      upsert: (...a: unknown[]) => upsert(...a),
      delete: () => del(),
    })),
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import {
  clearRemoteRecentlyViewed,
  deleteRemoteRecentlyViewed,
  fetchRemoteRecentlyViewed,
  mergeRecentlyViewed,
  runInBackground,
  upsertRemoteRecentlyViewed,
} from '../recentlyViewedSync';

const item = (productId: string, viewedAt: string) => ({ productId, viewedAt });

describe('mergeRecentlyViewed', () => {
  it('um item por produto, vence o viewedAt mais recente e ordena desc', () => {
    const merged = mergeRecentlyViewed(
      [item('a', '2026-12-01T10:00:00Z'), item('b', '2026-12-03T10:00:00Z')],
      [item('a', '2026-12-05T10:00:00Z'), item('c', '2026-12-02T10:00:00Z')],
      10,
    );
    expect(merged.map((i) => i.productId)).toEqual(['a', 'b', 'c']);
    expect(merged[0].viewedAt).toBe('2026-12-05T10:00:00Z');
  });

  it('respeita o limite', () => {
    const local = Array.from({ length: 8 }, (_, i) => item(`l${i}`, `2026-12-0${i + 1}T10:00:00Z`));
    const remote = Array.from({ length: 8 }, (_, i) =>
      item(`r${i}`, `2026-11-0${i + 1}T10:00:00Z`),
    );
    const merged = mergeRecentlyViewed(local, remote, 10);
    expect(merged).toHaveLength(10);
    expect(merged[0].productId).toBe('l7');
  });

  it('remoto vazio devolve o local', () => {
    expect(mergeRecentlyViewed([item('a', '2026-12-01T10:00:00Z')], [], 10)).toEqual([
      item('a', '2026-12-01T10:00:00Z'),
    ]);
  });
});

describe('chamadas ao banco', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsert.mockResolvedValue({ error: null });
    selectChain.eq.mockReturnValue(selectChain);
    selectChain.order.mockReturnValue(selectChain);
    deleteChain.eq.mockReturnValue(deleteChain);
    del.mockReturnValue(deleteChain);
  });

  it('fetch mapeia colunas e propaga erro', async () => {
    selectChain.limit.mockResolvedValueOnce({
      data: [{ product_id: 'p1', viewed_at: '2026-12-01T10:00:00Z' }],
      error: null,
    });
    await expect(fetchRemoteRecentlyViewed('u1', 10)).resolves.toEqual([
      item('p1', '2026-12-01T10:00:00Z'),
    ]);
    selectChain.limit.mockResolvedValueOnce({ data: null, error: new Error('rls') });
    await expect(fetchRemoteRecentlyViewed('u1', 10)).rejects.toThrow('rls');
  });

  it('upsert usa onConflict user_id,product_id e ignora lista vazia', async () => {
    await upsertRemoteRecentlyViewed('u1', []);
    expect(upsert).not.toHaveBeenCalled();
    await upsertRemoteRecentlyViewed('u1', [item('p1', '2026-12-01T10:00:00Z')]);
    expect(upsert).toHaveBeenCalledWith(
      [{ user_id: 'u1', product_id: 'p1', viewed_at: '2026-12-01T10:00:00Z' }],
      { onConflict: 'user_id,product_id' },
    );
  });

  it('delete por produto e limpar tudo filtram pelo dono', async () => {
    deleteChain.eq.mockResolvedValueOnce({ error: null });
    deleteChain.eq.mockReturnValueOnce(deleteChain).mockResolvedValueOnce({ error: null });
    await clearRemoteRecentlyViewed('u1');
    expect(deleteChain.eq).toHaveBeenCalledWith('user_id', 'u1');
    deleteChain.eq.mockReset();
    deleteChain.eq.mockReturnValueOnce(deleteChain).mockResolvedValueOnce({ error: null });
    await deleteRemoteRecentlyViewed('u1', 'p1');
    expect(deleteChain.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(deleteChain.eq).toHaveBeenCalledWith('product_id', 'p1');
  });
});

describe('runInBackground', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sem sessão não chama a operação', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const op = vi.fn();
    runInBackground(op, 'x');
    await vi.waitFor(() => expect(getSession).toHaveBeenCalled());
    await Promise.resolve();
    expect(op).not.toHaveBeenCalled();
  });

  it('com sessão chama a operação com o user id e engole erro', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    const op = vi.fn().mockRejectedValue(new Error('offline'));
    runInBackground(op, 'x');
    await vi.waitFor(() => expect(op).toHaveBeenCalledWith('u1'));
  });
});
