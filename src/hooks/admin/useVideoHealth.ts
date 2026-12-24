/**
 * useVideoHealth — painel de saúde dos vídeos de produto via RPC `check_video_health`
 * (SECURITY INVOKER, EXECUTE para authenticated). Consumido pelo MediaHealthCard em /admin/status.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { groupVideoHealth, type VideoHealthGroup } from '@/lib/system/media-health';

async function fetchVideoHealth(): Promise<VideoHealthGroup[]> {
  const { data, error } = await supabase.rpc('check_video_health');
  if (error) throw new Error(error.message);
  return groupVideoHealth(data ?? []);
}

export function useVideoHealth() {
  return useQuery({
    queryKey: ['video-health'],
    queryFn: fetchVideoHealth,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
