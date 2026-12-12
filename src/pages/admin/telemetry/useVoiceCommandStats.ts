import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// ============================================================================
// useVoiceCommandStats — agregado de comandos de voz (voice_command_logs)
// ----------------------------------------------------------------------------
// Lê de public.get_voice_command_stats(_user_id, _days) (SECURITY INVOKER).
// Sem _user_id: admin vê o geral; demais usuários veem só os próprios (RLS).
// ============================================================================

export type VoiceStatsWindow = 7 | 30 | 90;

export interface VoiceCommandStats {
  total: number;
  success: number;
  failed: number;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Normaliza o JSON {total, success, failed} devolvido pela RPC. */
export function parseVoiceCommandStats(raw: unknown): VoiceCommandStats {
  const r: Record<string, unknown> = raw && typeof raw === 'object' ? { ...raw } : {};
  return { total: num(r.total), success: num(r.success), failed: num(r.failed) };
}

/** Percentual com 1 casa; 0 quando não há comandos. */
export function voicePct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function useVoiceCommandStats(days: VoiceStatsWindow) {
  return useQuery<VoiceCommandStats>({
    queryKey: ['voice-command-stats', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_voice_command_stats', { _days: days });
      if (error) throw error;
      return parseVoiceCommandStats(data);
    },
    staleTime: 60_000,
  });
}
