/**
 * useIndexUsageReport — uso de índices do schema public via RPC dev-gated
 * `fn_dev_index_usage_report` (SECURITY DEFINER, só papel dev; migration 20261209190001).
 * Somente leitura: nada é apagado. Consumido por /admin/infra-ops (DevRoute).
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { parseIndexUsageReport, type IndexUsageRow } from '@/lib/ops/infra-diagnostics';

async function fetchIndexUsageReport(top: number, onlyReview: boolean): Promise<IndexUsageRow[]> {
  const { data, error } = await untypedRpc('fn_dev_index_usage_report', {
    _top: top,
    _only_review: onlyReview,
  });
  if (error) throw new Error(error.message);
  return parseIndexUsageReport(data);
}

export function useIndexUsageReport(onlyReview = true, top = 50) {
  return useQuery({
    queryKey: ['ops-index-usage-report', top, onlyReview],
    queryFn: () => fetchIndexUsageReport(top, onlyReview),
    staleTime: 120_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
