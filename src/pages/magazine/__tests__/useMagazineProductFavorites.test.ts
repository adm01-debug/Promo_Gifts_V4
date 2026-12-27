import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { useMagazineProductFavorites } from '../useMagazineProductFavorites';

const remote = vi.hoisted(() => ({ ok: true, addMany: vi.fn(), removeAll: vi.fn() }));

vi.mock('@/hooks/favorites/useFavoriteBulkAdd', () => ({
  useFavoriteBulkAdd: () => ({ addMany: remote.addMany, removeAll: remote.removeAll }),
}));

const LEGACY = 'magazine:product-favorites:v1:u1';

describe('useMagazineProductFavorites', () => {
  beforeEach(() => {
    localStorage.clear();
    useFavoritesStore.getState().clearFavorites();
    remote.ok = true;
    remote.addMany.mockReset().mockImplementation(async (entries: { productId: string }[]) => {
      for (const e of entries) useFavoritesStore.getState().addFavorite(e.productId);
      return { remote: remote.ok };
    });
    remote.removeAll.mockReset().mockImplementation(async (ids: string[]) => {
      for (const id of ids) useFavoritesStore.getState().removeFavorite(id);
      return { remote: remote.ok };
    });
  });

  it('mostra e altera os favoritos do site', () => {
    useFavoritesStore.getState().addFavorite('do-site');
    const { result } = renderHook(() => useMagazineProductFavorites('u1'));
    expect(result.current.favorites.has('do-site')).toBe(true);

    act(() => result.current.toggleFavorite('p1'));
    expect(useFavoritesStore.getState().isFavorite('p1')).toBe(true);

    act(() => result.current.toggleFavorite('do-site'));
    expect(useFavoritesStore.getState().isFavorite('do-site')).toBe(false);
  });

  it('junta a lista que só existia no navegador, sem apagá-la', async () => {
    localStorage.setItem(LEGACY, JSON.stringify(['antigo']));
    const { result, unmount } = renderHook(() => useMagazineProductFavorites('u1'));

    await waitFor(() => expect(localStorage.getItem(`${LEGACY}:merged`)).toBe('done'));
    expect(result.current.favorites.has('antigo')).toBe(true);
    expect(localStorage.getItem(LEGACY)).toBe(JSON.stringify(['antigo']));

    unmount();
    renderHook(() => useMagazineProductFavorites('u1'));
    expect(remote.addMany).toHaveBeenCalledTimes(1);
  });

  it('sem resposta da conta, tenta de novo e não ressuscita o que foi desfavoritado', async () => {
    remote.ok = false;
    localStorage.setItem(LEGACY, JSON.stringify(['a', 'b']));
    const first = renderHook(() => useMagazineProductFavorites('u1'));
    await waitFor(() => expect(localStorage.getItem(`${LEGACY}:merged`)).toBe('local'));
    first.unmount();
    useFavoritesStore.getState().removeFavorite('a');

    remote.ok = true;
    renderHook(() => useMagazineProductFavorites('u1'));

    await waitFor(() => expect(localStorage.getItem(`${LEGACY}:merged`)).toBe('done'));
    expect(remote.addMany).toHaveBeenLastCalledWith([{ productId: 'b' }]);
    expect(useFavoritesStore.getState().isFavorite('a')).toBe(false);
  });
});
