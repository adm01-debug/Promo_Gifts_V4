import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Total global de visualizações do produto (extraído de ProductDetail para manter o arquivo
 * dentro do limite de linhas; lógica inalterada).
 *
 * FIX BUG-VW-01 (2026-06-21): product_views SELECT RLS limits non-admin users to
 * only their own rows → regular users always saw their own visit count (1–5),
 * not the global total. products.view_count is maintained by a SECURITY DEFINER
 * trigger (fn_sync_product_view_count) which bypasses RLS and always reflects
 * the correct all-user all-time total. Reading from products is both correct and
 * one round-trip cheaper (no COUNT over N rows, just a single column read).
 */
export function useProductViewCount(id: string | undefined) {
  return useQuery({
    queryKey: ['product-view-count', id],
    queryFn: async () => {
      const { data: row } = await supabase
        .from('products')
        .select('view_count')
        .eq('id', id ?? '')
        .maybeSingle();
      // TS2339: view_count exists in the DB (migration 20250103080000, maintained by
      // fn_sync_product_view_count trigger) but types.ts is stale and lacks the column.
      // Type assertion bridges the gap until types are regenerated.
      return (row as { view_count: number | null } | null)?.view_count ?? 0;
    },
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
}
