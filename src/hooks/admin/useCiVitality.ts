/**
 * useCiVitality — snapshots e alertas do monitor de vitalidade da CI via RPC
 * `fn_dev_ci_vitality` (SECURITY DEFINER, só papel dev; migration 20261224170000).
 * Consumido pelo CiVitalityCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { normalizeCiVitality, type CiVitalityData } from '@/lib/system/ci-vitality';

const SNAPSHOT_LIMIT = 24;

async function fetchCiVitality(): Promise<CiVitalityData> {
  const { data, error } = await untypedRpc('fn_dev_ci_vitality', {
    p_limit: SNAPSHOT_LIMIT,
  });
  if (error) throw new Error(error.message);
  return normalizeCiVitality(data);
}

export function useCiVitality() {
  return useQuery({
    queryKey: ['ci-vitality', SNAPSHOT_LIMIT],
    queryFn: fetchCiVitality,
    staleTime: 120_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
