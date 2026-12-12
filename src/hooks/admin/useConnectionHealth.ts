/**
 * useConnectionHealth — uso de conexões do banco (db_connection_snapshots) via RPC
 * dev-gated `fn_dev_ops_connection_health` (SECURITY DEFINER, só papel dev;
 * migration 20261209050001).
 *
 * Consumido pelo card "Conexões do banco" em /admin/infra-ops (AdminInfraOpsPage, DevRoute).
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { parseConnectionHealth, type ConnectionHealth } from '@/lib/ops/connection-health';

async function fetchConnectionHealth(minutes: number): Promise<ConnectionHealth> {
  const { data, error } = await untypedRpc('fn_dev_ops_connection_health', {
    _minutes: minutes,
  });
  if (error) throw new Error(error.message);
  return parseConnectionHealth(data);
}

export function useConnectionHealth(minutes = 180) {
  return useQuery({
    queryKey: ['ops-connection-health', minutes],
    queryFn: () => fetchConnectionHealth(minutes),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
