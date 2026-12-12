/**
 * useImageCoverageTrend — série diária da cobertura de imagens (tabela `qa_image_coverage_log`,
 * foto horária gravada por fn_qa_check_image_coverage via cron). Leitura direta: a policy
 * `qa_coverage_read_authenticated` já libera SELECT para authenticated.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { dailyLastValue, type CoverageDailyPoint } from '@/lib/system/media-health';

const WINDOW_DAYS = 30;

async function fetchImageCoverageTrend(): Promise<CoverageDailyPoint[]> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('qa_image_coverage_log')
    .select('ran_at, critico_count, sem_normalizacao_count')
    .gte('ran_at', since)
    .order('ran_at', { ascending: true })
    .limit(800);
  if (error) throw new Error(error.message);
  return dailyLastValue(data ?? []);
}

export function useImageCoverageTrend() {
  return useQuery({
    queryKey: ['image-coverage-trend', WINDOW_DAYS],
    queryFn: fetchImageCoverageTrend,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
