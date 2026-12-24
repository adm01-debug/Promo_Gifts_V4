/**
 * useImageQualityReport — relatório de qualidade das imagens ativas de produto via RPC
 * `check_image_quality_report` (SECURITY INVOKER, EXECUTE para authenticated). Consumido pelo
 * MediaHealthCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { ImageQualityRow } from '@/lib/system/media-health';

async function fetchImageQualityReport(): Promise<ImageQualityRow[]> {
  const { data, error } = await supabase.rpc('check_image_quality_report');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export function useImageQualityReport() {
  return useQuery({
    queryKey: ['image-quality-report'],
    queryFn: fetchImageQualityReport,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
