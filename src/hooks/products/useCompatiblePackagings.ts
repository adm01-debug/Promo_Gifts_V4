import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useCompatiblePackagings — caixas (vendidas a parte, com SKU) que servem a UM
 * produto, via `fn_find_compatible_packagings`.
 *
 * A funcao ordena: recomendada, mesma fornecedora, ajuste (justo/bom/folgado) e
 * menor preco; devolve a folga minima em mm e o preco de venda (nao o custo).
 * Le `product_packaging_compatibility` (10 mil linhas calculadas pela esteira).
 * Nao chama para anonimo (`enabled`): a RPC e restrita a `authenticated`.
 */
export type FitRating = 'good' | 'loose' | 'tight';

export interface CompatiblePackaging {
  packaging_id: string;
  sku: string | null;
  name: string | null;
  price: number | null;
  fit_rating: string | null;
  gap_min_mm: number | null;
  same_supplier: boolean;
  recommended: boolean;
}

export const FIT_RATING_LABEL: Record<FitRating, string> = {
  tight: 'Justa',
  good: 'Boa',
  loose: 'Folgada',
};

export const compatiblePackagingsKey = (productId: string | undefined, limit: number) =>
  ['compatible-packagings', productId, limit] as const;

export function useCompatiblePackagings(
  productId: string | undefined,
  options: { limit?: number; enabled?: boolean } = {},
) {
  const limit = options.limit ?? 10;
  return useQuery({
    queryKey: compatiblePackagingsKey(productId, limit),
    enabled: !!productId && options.enabled !== false,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<CompatiblePackaging[]> => {
      const { data, error } = await supabase.rpc('fn_find_compatible_packagings', {
        p_product_id: productId!,
        p_limit: limit,
      });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        packaging_id: row.packaging_id,
        sku: row.sku,
        name: row.name,
        price: row.price,
        fit_rating: row.fit_rating,
        gap_min_mm: row.gap_min_mm,
        same_supplier: row.same_supplier,
        recommended: row.recommended,
      }));
    },
  });
}
