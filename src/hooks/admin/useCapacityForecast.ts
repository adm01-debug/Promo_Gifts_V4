/**
 * useCapacityForecast — previsão de crescimento do banco (capacity planning).
 *
 * Chama a RPC `fn_capacity_forecast(p_days_ahead)`, que já existia em produção sem nenhuma tela:
 * projeta products, product_variants, product_images e stock_snapshots e devolve o tamanho do banco.
 * Consumido pelo card "Capacidade do banco" em /admin/observabilidade (AdminRoute).
 * EXECUTE só para authenticated (migration 20261209080002 revoga anon).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  CAPACITY_DAYS_AHEAD,
  parseCapacityForecast,
  type CapacityRow,
} from '@/lib/ops/capacity-forecast';

export async function fetchCapacityForecast(daysAhead: number): Promise<CapacityRow[]> {
  const { data, error } = await supabase.rpc('fn_capacity_forecast', { p_days_ahead: daysAhead });
  if (error) throw new Error(error.message);
  return parseCapacityForecast(data);
}

export function useCapacityForecast(daysAhead = CAPACITY_DAYS_AHEAD) {
  return useQuery({
    queryKey: ['capacity-forecast', daysAhead] as const,
    queryFn: () => fetchCapacityForecast(daysAhead),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
