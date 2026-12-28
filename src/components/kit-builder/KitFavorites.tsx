/**
 * Favoritos dentro do montador: grava nas listas sincronizadas (as mesmas de
 * /favoritos). Um único observador para todos os cartões; fora do provider o
 * coração usa só o store local.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useFavoriteQuickAdd } from '@/hooks/favorites/useFavoriteQuickAdd';

interface KitFavorites {
  isSynced: (productId: string) => boolean;
  toggle: (product: { id: string; price?: number }) => void;
}

const KitFavoritesContext = createContext<KitFavorites | null>(null);

export function KitFavoritesProvider({ children }: { children: ReactNode }) {
  const { handleFavoriteClick, membership } = useFavoriteQuickAdd();
  const value = useMemo<KitFavorites>(
    () => ({
      isSynced: (productId) => membership.has(productId),
      // `shiftKey`: vai direto para a última lista usada, sem abrir o seletor de listas.
      toggle: (product) => {
        handleFavoriteClick(product, { shiftKey: true });
      },
    }),
    [handleFavoriteClick, membership],
  );
  return <KitFavoritesContext.Provider value={value}>{children}</KitFavoritesContext.Provider>;
}

export function useKitFavorites() {
  return useContext(KitFavoritesContext);
}
