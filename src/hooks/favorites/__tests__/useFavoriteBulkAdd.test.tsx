import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: { user: { id: 'u1' } as { id: string } | null },
  rpc: vi.fn(),
  upsert: vi.fn(),
  del: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    from: () => ({ upsert: mocks.upsert, delete: () => ({ eq: () => ({ in: mocks.del }) }) }),
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));

import { useFavoriteBulkAdd } from '@/hooks/favorites/useFavoriteBulkAdd';
import { useFavoritesStore } from '@/stores/useFavoritesStore';

const entry = (id: string) => ({ productId: id, priceAtSave: 12.5 });

describe('useFavoriteBulkAdd', () => {
  beforeEach(() => {
    mocks.auth.user = { id: 'u1' };
    mocks.rpc.mockReset();
    mocks.upsert.mockReset();
    mocks.del.mockReset();
    mocks.invalidateQueries.mockReset();
    useFavoritesStore.getState().clearFavorites();
  });

  it('grava os favoritos em favorite_items na lista padrao do usuario', async () => {
    mocks.rpc.mockResolvedValue({ data: 'list-1', error: null });
    mocks.upsert.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useFavoriteBulkAdd());
    const res = await result.current.addMany([entry('p1'), entry('p2')]);

    expect(mocks.rpc).toHaveBeenCalledWith('ensure_default_favorite_list', { _user_id: 'u1' });
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
    const [rows, options] = mocks.upsert.mock.calls[0];
    expect(rows).toEqual([
      expect.objectContaining({ list_id: 'list-1', user_id: 'u1', product_id: 'p1' }),
      expect.objectContaining({ list_id: 'list-1', user_id: 'u1', product_id: 'p2' }),
    ]);
    expect(options).toEqual({
      onConflict: 'list_id,product_id,variant_id',
      ignoreDuplicates: true,
    });
    expect(res).toEqual({ added: 2, saved: 2, remote: true });
    expect(useFavoritesStore.getState().isFavorite('p1')).toBe(true);
  });

  it('mantem o favorito local e devolve error quando a nuvem falha', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    const { result } = renderHook(() => useFavoriteBulkAdd());
    const res = await result.current.addMany([entry('p3')]);

    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(res.remote).toBe(false);
    expect(res.error).toBe('boom');
    expect(res.added).toBe(1);
    expect(useFavoritesStore.getState().isFavorite('p3')).toBe(true);
  });

  it('nao chama o servidor quando o usuario e anonimo', async () => {
    mocks.auth.user = null;

    const { result } = renderHook(() => useFavoriteBulkAdd());
    const res = await result.current.addMany([entry('p4')]);

    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(res).toEqual({ added: 1, saved: 0, remote: false });
  });

  it('remove do servidor todos os favoritos informados', async () => {
    useFavoritesStore.getState().addFavorite('p5');
    mocks.del.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useFavoriteBulkAdd());
    const res = await result.current.removeAll(['p5']);

    expect(mocks.del).toHaveBeenCalledWith('product_id', ['p5']);
    expect(res.remote).toBe(true);
    expect(useFavoritesStore.getState().isFavorite('p5')).toBe(false);
  });
});
