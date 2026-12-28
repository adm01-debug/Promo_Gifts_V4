import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { FavoritesOwnerSync } from '../FavoritesOwnerSync';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, isLoading: false }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));

const ids = () => useFavoritesStore.getState().favorites.map((f) => f.productId);

describe('favoritos do aparelho por pessoa', () => {
  const view = () => render(<FavoritesOwnerSync />);

  beforeEach(() => {
    localStorage.clear();
    auth.user = null;
    auth.isLoading = false;
    useFavoritesStore.setState({ favorites: [], favoriteIds: new Set(), favoriteCount: 0 });
  });

  const entrar = (screen: ReturnType<typeof view>, id: string | null) => {
    auth.user = id ? { id } : null;
    screen.rerender(<FavoritesOwnerSync />);
  };

  it('quem já usava fica com os atuais; o colega não os vê; na volta continuam lá', () => {
    localStorage.setItem(
      'product-favorites',
      JSON.stringify([{ productId: 'antigo', addedAt: '2026-01-01' }]),
    );
    const screen = view();
    entrar(screen, 'ana');
    expect(ids()).toEqual(['antigo']);

    entrar(screen, null);
    expect(ids()).toEqual([]);

    entrar(screen, 'bia');
    expect(ids()).toEqual([]);
    useFavoritesStore.getState().addFavorite('da-bia');

    entrar(screen, 'ana');
    expect(ids()).toEqual(['antigo']);

    entrar(screen, 'bia');
    expect(ids()).toEqual(['da-bia']);
  });

  it('não mexe em nada enquanto a sessão está carregando', () => {
    localStorage.setItem('product-favorites', JSON.stringify([{ productId: 'antigo' }]));
    auth.isLoading = true;
    view();
    expect(localStorage.getItem('product-favorites:owner')).toBeNull();
  });
});
