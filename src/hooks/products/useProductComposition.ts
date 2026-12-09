/** Composição de material de um produto (RPC get_product_composition), agrupada por parte. */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CompositionRow {
  material_name: string;
  group_name: string;
  part: string;
  percentage: number;
}

export interface CompositionPart {
  part: string;
  items: Array<{ material: string; percentage: number | null }>;
}

const TOLERANCE = 0.01;

/**
 * Agrupa por parte. Se a soma dos percentuais de uma parte não fecha 100, os percentuais dela
 * são omitidos (`percentage: null`) para não induzir erro ao vendedor.
 */
export function groupComposition(rows: CompositionRow[]): CompositionPart[] {
  const byPart = new Map<string, CompositionRow[]>();
  for (const r of rows) {
    const key = r.part?.trim() || 'Produto';
    byPart.set(key, [...(byPart.get(key) ?? []), r]);
  }
  return [...byPart.entries()].map(([part, list]) => {
    const sum = list.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0);
    const closes = Math.abs(sum - 100) <= TOLERANCE;
    return {
      part,
      items: list.map((r) => ({
        material: r.material_name,
        percentage: closes ? Number(r.percentage) : null,
      })),
    };
  });
}

export function useProductComposition(productId: string | null | undefined) {
  return useQuery({
    queryKey: ['product-composition', productId],
    queryFn: async (): Promise<CompositionPart[]> => {
      const { data, error } = await supabase.rpc('get_product_composition', {
        p_product_id: productId ?? '',
      });
      if (error) throw error;
      return groupComposition((data ?? []) as CompositionRow[]);
    },
    enabled: !!productId,
    staleTime: 10 * 60 * 1000,
  });
}
