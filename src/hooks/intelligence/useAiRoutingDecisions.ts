import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  parseRoutingDecision,
  type RoutingDecision,
  type RoutingRow,
} from '@/lib/ai/routing-decisions';

export type AiRoutingPeriod = 'day' | 'month' | 'week';

export interface AiRoutingData {
  decisions: RoutingDecision[];
  /** id do modelo -> nome para exibir. */
  modelNames: Record<string, string>;
}

const PERIOD_DAYS: Record<AiRoutingPeriod, number> = { day: 1, week: 7, month: 30 };
export const AI_ROUTING_LIMIT = 200;

/**
 * Decisões do roteador de IA no período (tabela `ai_routing_decisions`; SELECT restrito pela RLS
 * a dev/supervisor/admin). Os nomes dos modelos vêm de `ai_models` numa segunda consulta.
 */
export function useAiRoutingDecisions(period: AiRoutingPeriod) {
  return useQuery({
    queryKey: ['ai-routing-decisions', period],
    queryFn: async (): Promise<AiRoutingData> => {
      const since = new Date(Date.now() - PERIOD_DAYS[period] * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from('ai_routing_decisions')
        .select(
          'id, created_at, function_name, outcome, total_attempts, total_duration_ms, final_model_id, attempted_models, attempted_outcomes',
        )
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(AI_ROUTING_LIMIT);
      if (error) throw error;

      const decisions = ((data ?? []) as RoutingRow[]).map(parseRoutingDecision);
      const ids = [
        ...new Set(decisions.flatMap((d) => [d.finalModelId, ...d.attempts.map((a) => a.modelId)])),
      ].filter((id): id is string => !!id);

      const modelNames: Record<string, string> = {};
      if (ids.length > 0) {
        const { data: models, error: modelsError } = await supabase
          .from('ai_models')
          .select('id, display_name')
          .in('id', ids);
        if (modelsError) throw modelsError;
        for (const m of models ?? []) modelNames[m.id] = m.display_name;
      }
      return { decisions, modelNames };
    },
    staleTime: 60_000,
  });
}
