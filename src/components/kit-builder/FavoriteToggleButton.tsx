/**
 * Favorite Toggle Button
 * Ícone de coração reusado nos cards de item e de caixa do Kit Maker.
 * No montador grava nas listas sincronizadas (`KitFavoritesProvider`), as de
 * /favoritos; fora dele, no store local do catálogo.
 */
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { useKitFavorites } from './KitFavorites';

interface FavoriteToggleButtonProps {
  productId: string;
  productName: string;
  /** Preço no momento em que foi favoritado. */
  price?: number;
  className?: string;
}

export function FavoriteToggleButton({
  productId,
  productName,
  price,
  className,
}: FavoriteToggleButtonProps) {
  // Subscribe to `favoriteIds` (not the stable `isFavorite` function reference)
  // so the icon re-renders when the store changes — same pattern as the catalog
  // pages, which subscribe to a changing slice (e.g. `favoriteCount`) alongside it.
  const favoriteIds = useFavoritesStore((s) => s.favoriteIds);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const synced = useKitFavorites();
  const favorited = favoriteIds.has(productId) || !!synced?.isSynced(productId);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-label={favorited ? `Remover ${productName} dos favoritos` : `Favoritar ${productName}`}
      aria-pressed={favorited}
      onClick={(e) => {
        e.stopPropagation();
        if (synced) synced.toggle({ id: productId, price });
        else toggleFavorite(productId);
      }}
    >
      <Heart className={cn('h-4 w-4', favorited && 'fill-destructive text-destructive')} />
    </Button>
  );
}
