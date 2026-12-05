import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { techniqueService } from '@/services/techniqueService';
import { logger } from '@/lib/logger';

export interface UseProductsByTechniqueReturn {
  /** Set de product IDs que aceitam alguma das técnicas selecionadas */
  productIds: Set<string>;
  /** Se está carregando */
  isLoading: boolean;
  /** Erro da RPC, se houver (o chamador NÃO deve zerar a grade nesse caso) */
  error: Error | null;
  /** Se há filtro de técnica ativo */
  hasFilter: boolean;
}

/**
 * Hook para buscar IDs de produtos que aceitam as técnicas selecionadas.
 *
 * O catálogo leve não traz técnicas no produto (`metadata.techniques` nunca é
 * preenchido), então a filtragem é feita no servidor pela RPC
 * `fn_products_by_technique` — mesmo padrão de useProductsByMaterial (Set de IDs).
 *
 * @param techniqueIds ids de `personalization_techniques` (valor guardado em
 *   `filters.techniques` pelo painel). A RPC também aceita códigos.
 */
export function useProductsByTechnique(techniqueIds: string[] = []): UseProductsByTechniqueReturn {
  const hasFilter = techniqueIds.length > 0;

  // Ordena para chave estável — mesma seleção em ordem diferente → mesmo cache.
  const stableIds = useMemo(() => [...techniqueIds].sort(), [techniqueIds]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['products-by-technique', stableIds],
    queryFn: async () => {
      try {
        return await techniqueService.getProductsByTechniques(stableIds);
      } catch (err) {
        logger.error('[useProductsByTechnique] falha ao buscar produtos por técnica', {
          error: err,
          techniqueIds: stableIds,
        });
        throw err;
      }
    },
    enabled: hasFilter,
    staleTime: 2 * 60 * 1000, // 2 minutos
    gcTime: 10 * 60 * 1000, // 10 minutos
  });

  const productIds = useMemo(() => new Set(data?.productIds ?? []), [data?.productIds]);

  return {
    productIds,
    isLoading: hasFilter ? isLoading : false,
    error: hasFilter ? (error as Error | null) : null,
    hasFilter,
  };
}
