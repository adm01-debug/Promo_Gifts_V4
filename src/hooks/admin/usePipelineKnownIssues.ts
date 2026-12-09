/**
 * usePipelineKnownIssues — bugs conhecidos do pipeline (tabela `pipeline_known_issues`) via RPC
 * `fn_dev_pipeline_known_issues` (SECURITY DEFINER, só papel dev; migration 20261209060000).
 * Mesmo padrão do useMedallionHealth. Consumido pelo PipelineKnownIssuesCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import type { PipelineKnownIssue } from '@/lib/system/pipeline-observability';

async function fetchPipelineKnownIssues(): Promise<PipelineKnownIssue[]> {
  const { data, error } = await untypedRpc('fn_dev_pipeline_known_issues');
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as PipelineKnownIssue[]) : [];
}

export function usePipelineKnownIssues() {
  return useQuery({
    queryKey: ['pipeline-known-issues'],
    queryFn: fetchPipelineKnownIssues,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
