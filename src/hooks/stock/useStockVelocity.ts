/**
 * useStockVelocity — leitura de `public.v_stock_velocity_safe`.
 *
 * É a única porta da aplicação para essa view: `security_invoker=true` com
 * `SELECT` para `authenticated` e `anon` revogado, então a RLS das tabelas
 * subjacentes continua valendo. A view já entrega o giro winsorizado no p99,
 * por isso a UI não precisa (nem deve) recalcular o cap.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { StockVelocityRow } from '@/lib/stock/velocity';

export const STOCK_VELOCITY_LIMIT = 500;
export const STOCK_VELOCITY_QUERY_KEY = 'stock-velocity-safe';

const COLUMNS =
  'variant_id,product_id,avg_daily_depletion_7d,avg_daily_depletion_30d,avg_daily_depletion_90d,raw_avg_depletion_30d,p99_cap_30d,was_capped,total_depleted_7d,total_depleted_30d,total_depleted_90d,active_days_30d';

export interface UseStockVelocityResult {
  rows: StockVelocityRow[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useStockVelocity(limit: number = STOCK_VELOCITY_LIMIT): UseStockVelocityResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [STOCK_VELOCITY_QUERY_KEY, limit],
    queryFn: async (): Promise<StockVelocityRow[]> => {
      const { data: rowsData, error: queryError } = await supabase
        .from('v_stock_velocity_safe')
        .select(COLUMNS)
        .order('avg_daily_depletion_30d', { ascending: false, nullsFirst: false })
        .limit(limit);
      if (queryError) throw new Error(queryError.message);
      return rowsData ?? [];
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    rows: data ?? [],
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}

const SEARCH_PRODUCT_LIMIT = 100;

/**
 * Giro dos produtos cujo nome casa com a busca, para achar o que está fora das
 * linhas de maior giro. Sem termo (ou com menos de 3 letras) não consulta nada.
 */
export function useStockVelocitySearch(term: string) {
  const search = term.trim().replace(/[%_]/g, '');
  return useQuery({
    queryKey: [STOCK_VELOCITY_QUERY_KEY, 'search', search],
    enabled: search.length >= 3,
    queryFn: async (): Promise<StockVelocityRow[]> => {
      const { data: products, error: productsError } = await supabase
        .from('v_products_public')
        .select('id')
        .ilike('name', `%${search}%`)
        .limit(SEARCH_PRODUCT_LIMIT);
      if (productsError) throw new Error(productsError.message);
      const ids = (products ?? []).flatMap((p) => (p.id ? [p.id] : []));
      if (ids.length === 0) return [];
      const { data, error } = await supabase
        .from('v_stock_velocity_safe')
        .select(COLUMNS)
        .in('product_id', ids)
        .order('avg_daily_depletion_30d', { ascending: false, nullsFirst: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });
}
