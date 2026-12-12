import { useCallback, useMemo, useState } from 'react';
import type { Product } from '@/types/product-catalog';
import type { useFavoriteQuickAdd } from '@/hooks/favorites/useFavoriteQuickAdd';

type FavoriteQuickAdd = ReturnType<typeof useFavoriteQuickAdd>;

/**
 * Estado do seletor de lista (QuickListPicker) usado ao favoritar no catálogo.
 * Fica fora do useCatalogState para não inflar o hook principal.
 */
export function useFavoritePicker(favQuickAdd: FavoriteQuickAdd) {
  const [product, setProduct] = useState<Product | null>(null);

  const open = useCallback((next: Product) => setProduct(next), []);
  const close = useCallback(() => setProduct(null), []);

  const existingListIds = useMemo(() => {
    const productId = product?.id;
    return new Set<string>(productId ? (favQuickAdd.membership.get(productId) ?? []) : []);
  }, [product, favQuickAdd.membership]);

  const pick = useCallback(
    (listId: string) => {
      if (product) void favQuickAdd.addToList(listId, product);
      setProduct(null);
    },
    [favQuickAdd, product],
  );

  const createAndPick = useCallback(
    async (name: string) => {
      if (!product) throw new Error('Nenhum produto selecionado');
      const listId = await favQuickAdd.createAndAdd(name, product);
      setProduct(null);
      return listId;
    },
    [favQuickAdd, product],
  );

  return {
    product,
    open,
    close,
    lists: favQuickAdd.lists,
    existingListIds,
    pick,
    createAndPick,
  };
}