/**
 * useSpotHealthLog — últimas 30 notas diárias de saúde do catálogo Spot (spot_health_log).
 * A policy spot_health_log_auth_read deixa qualquer logado ler; o card só é montado dentro de
 * página admin (ObservabilityDashboard).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { SpotHealthRow } from '@/lib/ops/spot-health';

async function fetchSpotHealthLog(): Promise<SpotHealthRow[]> {
  const { data, error } = await supabase
    .from('spot_health_log')
    .select(
      'check_at,health_score_pct,notes,missing_cf_id,downloading_stuck,error_videos,active_products,products_with_main',
    )
    .order('check_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((row) =>
    row.check_at === null ? [] : [{ ...row, check_at: row.check_at }],
  );
}

export function useSpotHealthLog() {
  return useQuery({
    queryKey: ['spot-health-log'],
    queryFn: fetchSpotHealthLog,
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
