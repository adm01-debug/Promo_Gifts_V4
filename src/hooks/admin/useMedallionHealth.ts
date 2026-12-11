/**
 * useMedallionHealth — observabilidade do pipeline Medallion (Bronze→Prata→Ouro)
 * lida das views Ouro de monitoramento do SSOT via RPC `fn_dev_medallion_health`
 * (SECURITY DEFINER, só papel dev — as views não têm SELECT para authenticated
 * desde 20260716192234; migration 20261112120300):
 *
 *   - vw_medallion_coverage: cobertura de enriquecimento por fornecedor/camada
 *     (NCM, materiais, tags, meta, IPI, descrição, categoria, display_name)
 *   - v_pipeline_progress:   progresso das fases do pipeline (etapas concluídas,
 *     em andamento, com erro, pendentes, % completo)
 *   - regressions: quedas de cobertura > 2 pontos vs máximo de 7 dias
 *     (fn_check_coverage_regression, lida de medallion_coverage_snapshots)
 *   - history: média diária de cobertura por camada nos últimos 30 dias
 *     (migration 20261209080001)
 *
 * Consumido pelo MedallionPipelineCard em /system/status.
 */
import { useQuery } from '@tanstack/react-query';
import type { MedallionCoverageRow, PipelineProgressRow } from '@/integrations/supabase/gold';
import {
  parseCoverageHistory,
  parseCoverageRegressions,
  type CoverageHistoryPoint,
  type CoverageRegressionRow,
} from '@/lib/ops/medallion-coverage';
import { untypedRpc } from '@/lib/supabase-untyped';

export interface MedallionHealth {
  coverage: MedallionCoverageRow[];
  progress: PipelineProgressRow[];
  regressions: CoverageRegressionRow[];
  history: CoverageHistoryPoint[];
}

export async function fetchMedallionHealth(): Promise<MedallionHealth> {
  const { data, error } = await untypedRpc('fn_dev_medallion_health');
  if (error) throw new Error(error.message);

  // Payload de uma RPC anterior à 20261209080001 não tem regressions/history: viram listas vazias.
  const payload = (data ?? {}) as {
    coverage?: MedallionCoverageRow[];
    progress?: PipelineProgressRow[];
    regressions?: unknown;
    history?: unknown;
  };
  return {
    coverage: payload.coverage ?? [],
    progress: payload.progress ?? [],
    regressions: parseCoverageRegressions(payload.regressions),
    history: parseCoverageHistory(payload.history),
  };
}

export function useMedallionHealth() {
  return useQuery({
    queryKey: ['medallion-health'],
    queryFn: fetchMedallionHealth,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
