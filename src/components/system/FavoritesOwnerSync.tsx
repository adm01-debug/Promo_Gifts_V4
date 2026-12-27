import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useFavoritesStore } from '@/stores/useFavoritesStore';

/** Mantém os favoritos do aparelho ligados à pessoa que está logada. */
export function FavoritesOwnerSync() {
  const { user, isLoading } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!isLoading) useFavoritesStore.getState().setOwner(userId);
  }, [userId, isLoading]);

  return null;
}
