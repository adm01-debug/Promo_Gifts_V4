import { useQuery } from '@tanstack/react-query';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

export type SiteWatchTarget = 'api' | 'publicacao' | 'site';

export interface SiteWatchState {
  target: SiteWatchTarget;
  status: 'down' | 'up';
  failing_since: string | null;
  last_check_at: string;
  last_detail: string;
}

export interface SiteWatchEvent {
  id: string;
  target: SiteWatchTarget;
  kind: 'lembrete' | 'queda' | 'volta';
  detail: string;
  delivery: Record<string, string>;
  created_at: string;
}

export type SiteWatchStatus =
  | { available: false }
  | {
      available: true;
      states: SiteWatchState[];
      events: SiteWatchEvent[];
      destination: string | null;
      emailConfigured: boolean;
    };

async function loadStatus(): Promise<SiteWatchStatus> {
  const { data, error } = await invokeEdge<SiteWatchStatus>('site-watch', {
    body: { action: 'status' },
  });
  // Função ainda não publicada: o gateway responde 404 (ou o navegador barra o preflight).
  if (error?.status === 404 || error?.status === 0) return { available: false };
  if (error) throw new Error(error.message);
  if (!data) throw new Error('resposta vazia');
  return data;
}

export function useSiteWatch() {
  return useQuery({
    queryKey: ['site-watch'],
    queryFn: loadStatus,
    refetchInterval: 60_000,
    retry: false,
  });
}
