/**
 * Favoritos da etapa de produtos da revista: são os mesmos do site
 * (`useFavoritesStore` + lista padrão em `favorite_items`).
 */
import { useCallback, useEffect } from 'react';
import { useFavoriteBulkAdd } from '@/hooks/favorites/useFavoriteBulkAdd';
import { logger } from '@/lib/logger';
import { favoritesBelongToOther } from '@/stores/favoritesOwner';
import { useFavoritesStore } from '@/stores/useFavoritesStore';

/** Lista antiga, só do navegador. Nunca é apagada: só é juntada à do site. */
const LEGACY_PREFIX = 'magazine:product-favorites:v1';

function legacyKey(userId: string): string {
  return `${LEGACY_PREFIX}:${encodeURIComponent(userId)}`;
}

function readLegacy(userId: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(legacyKey(userId)) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((id): id is string => typeof id === 'string' && id.length <= 100);
  } catch {
    return [];
  }
}

export function useMagazineProductFavorites(userId: string) {
  const favorites = useFavoritesStore((s) => s.favoriteIds);
  const { addMany, removeAll } = useFavoriteBulkAdd();

  // Junta a lista antiga na primeira abertura. "local" = entrou no aparelho, mas
  // a conta não respondeu: tenta de novo só com o que continua favoritado.
  useEffect(() => {
    if (userId === 'anonymous' || favoritesBelongToOther(userId)) return;
    const flag = `${legacyKey(userId)}:merged`;
    const state = window.localStorage.getItem(flag);
    if (state === 'done') return;
    const { isFavorite } = useFavoritesStore.getState();
    const ids = readLegacy(userId).filter((id) => state !== 'local' || isFavorite(id));
    if (ids.length === 0) return;
    addMany(ids.map((productId) => ({ productId })))
      .then((result) => window.localStorage.setItem(flag, result.remote ? 'done' : 'local'))
      .catch((error: unknown) => logger.warn('[revista] favoritos antigos não juntados', error));
  }, [userId, addMany]);

  const toggleFavorite = useCallback(
    (productId: string) => {
      const isFavorite = useFavoritesStore.getState().isFavorite(productId);
      const change = isFavorite ? removeAll([productId]) : addMany([{ productId }]);
      change.catch((error: unknown) => logger.warn('[revista] favorito não salvo', error));
    },
    [addMany, removeAll],
  );

  return { favorites, toggleFavorite };
}
