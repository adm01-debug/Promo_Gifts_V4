/**
 * useProductStockSyncedAt (P0 #44)
 *
 * Resolve a data de sincronização de estoque exibida na página do produto:
 * a da variação selecionada; se ela não tiver carimbo de estoque no Ouro, a mais recente
 * disponível entre as variações (para não esconder o badge por causa de uma cor
 * sem mapeamento); `null` quando nenhuma variação tem âncora.
 *
 * Vive fora do `ProductDetailHero` para não inflar o arquivo do hero.
 */
import { useMemo } from 'react';

import { useStockFreshness } from '@/hooks/products/useStockFreshness';

interface VariationLike {
  id: string;
}

export function useProductStockSyncedAt(
  variations: readonly VariationLike[] | null | undefined,
  selectedVariationId: string | null | undefined,
): string | null {
  const variationIds = useMemo(
    () => (variations ?? []).map((v) => v.id).filter(Boolean),
    [variations],
  );
  const { freshnessByVariant } = useStockFreshness(variationIds);

  return useMemo(() => {
    if (selectedVariationId) {
      const selected = freshnessByVariant.get(selectedVariationId);
      if (selected) return selected;
    }
    return variationIds.map((id) => freshnessByVariant.get(id)).find(Boolean) ?? null;
  }, [freshnessByVariant, selectedVariationId, variationIds]);
}
