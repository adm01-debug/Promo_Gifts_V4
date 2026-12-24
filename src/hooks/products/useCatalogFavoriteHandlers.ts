import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { useFavoritePicker } from '@/hooks/favorites/useFavoritePicker';
import type { useFavoriteQuickAdd } from '@/hooks/favorites';
import type { FavoriteVariantInfo } from '@/stores/useFavoritesStore';
import type { Product } from '@/types/product-catalog';

/**
 * Handlers de favoritar do catálogo, extraídos de useCatalogState.
 * Seletor de lista (QuickListPicker): 2+ listas e sem Shift → abre o picker.
 */
export function useCatalogFavoriteHandlers(favQuickAdd: ReturnType<typeof useFavoriteQuickAdd>) {
  const favoritePicker = useFavoritePicker(favQuickAdd);

  const handleFavoriteProduct = useCallback(
    (product: Product, e?: MouseEvent) => {
      const result = favQuickAdd.handleFavoriteClick(product, { shiftKey: e?.shiftKey });
      if (!result.resolved && result.reason === 'picker-needed') {
        favoritePicker.open(product);
      }
    },
    [favQuickAdd, favoritePicker],
  );

  // FIX B-4 (auditoria 2026-11-28): favoritar com variante (cor/tamanho) pelo card do
  // catálogo gravava só no navegador (useFavoritesStore local), mesmo autenticado.
  // ProductCard/ProductListItem chamam esta função quando o usuário confirma uma
  // variante no picker interno do card, delegando ao mesmo fluxo server-synced
  // já usado pelo botão simples de favoritar (useFavoriteQuickAdd).
  const handleFavoriteAdd = useCallback(
    (product: Product, variant?: FavoriteVariantInfo) => {
      const result = favQuickAdd.handleFavoriteClick(product, { variant });
      if (!result.resolved && result.reason === 'picker-needed') {
        favoritePicker.open(product);
      }
    },
    [favQuickAdd, favoritePicker],
  );

  // BUG-KBD-01 FIX: handleFavoriteProduct estava nas deps do keyboard useEffect.
  // Como depende de favQuickAdd/toggleFavorite/toast, era recriada com frequencia,
  // causando re-registro desnecessario do listener a cada render do catalogo.
  // Solucao: capturar a versao mais recente em ref sem adicionar deps instaveis.
  const handleFavoriteProductRef = useRef(handleFavoriteProduct);
  useEffect(() => {
    handleFavoriteProductRef.current = handleFavoriteProduct;
  }, [handleFavoriteProduct]);

  return { favoritePicker, handleFavoriteProduct, handleFavoriteAdd, handleFavoriteProductRef };
}
