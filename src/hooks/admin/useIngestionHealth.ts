/**
 * useIngestionHealth — saúde da esteira de ingestão (último run por fornecedor/feed)
 * via RPC dev-gated `fn_dev_ingestion_health` (SECURITY DEFINER, só papel dev;
 * migration 20261209190001). Consumido por /admin/infra-ops (DevRoute).
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { parseIngestionHealth, type IngestionHealth } from '@/lib/ops/infra-diagnostics';

async function fetchIngestionHealth(): Promise<IngestionHealth> {
  const { data, error } = await untypedRpc('fn_dev_ingestion_health');
  if (error) throw new Error(error.message);
  return parseIngestionHealth(data);
}

export function useIngestionHealth() {
  return useQuery({
    queryKey: ['ops-ingestion-health'],
    queryFn: fetchIngestionHealth,
    staleTime: 120_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
