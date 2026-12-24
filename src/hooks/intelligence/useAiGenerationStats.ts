import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { parseAiGenerationStats, type AiGenerationStats } from '@/lib/ai/generation-stats';

export const AI_GENERATION_STATS_QUERY_KEY = ['ai-generation-stats'] as const;

/**
 * Cobertura das descrições geradas por IA (RPC `get_ai_generation_stats`, SECURITY INVOKER).
 * A função faz vários COUNT sobre `products`, então o cache é de 5 min.
 */
export function useAiGenerationStats() {
  return useQuery({
    queryKey: AI_GENERATION_STATS_QUERY_KEY,
    queryFn: async (): Promise<AiGenerationStats> => {
      const { data, error } = await supabase.rpc('get_ai_generation_stats');
      if (error) throw error;
      return parseAiGenerationStats(data);
    },
    staleTime: 5 * 60 * 1000,
  });
}
