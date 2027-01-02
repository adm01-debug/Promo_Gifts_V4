/**
 * useProductStockSyncedAt (P0 #44)
 *
 * Resolve a data de sincronização de estoque exibida na página do produto:
 * a da variação selecionada (sem carimbo = `null`: a hora de outra cor não vale para ela);
 * sem seleção, a mais antiga entre as variações; `null` quando nenhuma tem âncora.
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
    if (selectedVariationId) return freshnessByVariant.get(selectedVariationId) ?? null;
    const stamps = variationIds.flatMap((id) => freshnessByVariant.get(id) ?? []);
    return stamps.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  }, [freshnessByVariant, selectedVariationId, variationIds]);
}
