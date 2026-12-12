/**
 * usePipelineHealthHistory — histórico do health check do pipeline (tabela `pipeline_health_log`,
 * gravada a cada 4 h por fn_run_pipeline_health_check) via RPC `fn_dev_pipeline_health_history`
 * (SECURITY DEFINER, só papel dev; migration 20261209060000). Consumido pelo
 * PipelineHealthHistoryCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { normalizeHealthRuns, type PipelineHealthRun } from '@/lib/system/pipeline-observability';

const HISTORY_LIMIT = 42;

async function fetchPipelineHealthHistory(): Promise<PipelineHealthRun[]> {
  const { data, error } = await untypedRpc('fn_dev_pipeline_health_history', {
    p_limit: HISTORY_LIMIT,
  });
  if (error) throw new Error(error.message);
  return normalizeHealthRuns(data);
}

export function usePipelineHealthHistory() {
  return useQuery({
    queryKey: ['pipeline-health-history', HISTORY_LIMIT],
    queryFn: fetchPipelineHealthHistory,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
