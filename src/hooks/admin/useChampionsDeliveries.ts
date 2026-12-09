/**
 * useChampionsDeliveries — visibilidade das entregas do gatilho de orçamento ao
 * Champions V2 (`webhook_dispatcher_log`, escrita por fn_notify_champions_on_quote_status).
 *
 * RLS: SELECT só admin/dev ("Admins podem ler dispatcher_log"). A view
 * v_webhook_delivery_stats não tem GRANT para authenticated, então os KPIs são
 * calculados aqui sobre as linhas da janela (a tabela é pequena e tem cleanup).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export const CHAMPIONS_PAGE_SIZE = 20;
export const CHAMPIONS_STATS_WINDOW_HOURS = 72;
const STATS_ROW_CAP = 2000;

export type ChampionsStatusFilter = 'all' | 'delivered' | 'failed' | 'pending' | 'timeout';

const CHAMPIONS_STATUS_FILTERS: ReadonlyArray<string> = [
  'all',
  'delivered',
  'failed',
  'pending',
  'timeout',
];

export const isChampionsStatusFilter = (v: string): v is ChampionsStatusFilter =>
  CHAMPIONS_STATUS_FILTERS.includes(v);

export interface ChampionsDeliveryRow {
  id: string;
  trigger_event: string;
  quote_id: string | null;
  quote_status: string | null;
  delivery_status: string;
  http_status: number | null;
  duration_ms: number | null;
  error_message: string | null;
  fired_at: string;
}

export interface ChampionsStats {
  total: number;
  delivered: number;
  failed: number;
  timeouts: number;
  pending: number;
  /** % de entregas delivered sobre as já concluídas (exclui pending); null sem base. */
  successRatePct: number | null;
  avgDurationMs: number | null;
  maxDurationMs: number | null;
}

interface StatsRow {
  delivery_status: string;
  duration_ms: number | null;
}

export function summarizeChampionsDeliveries(rows: StatsRow[]): ChampionsStats {
  const count = (s: string) => rows.filter((r) => r.delivery_status === s).length;
  const delivered = count('delivered');
  const failed = count('failed');
  const timeouts = count('timeout');
  const pending = count('pending');
  const settled = delivered + failed + timeouts;
  const durations = rows
    .map((r) => r.duration_ms)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
  return {
    total: rows.length,
    delivered,
    failed,
    timeouts,
    pending,
    successRatePct: settled > 0 ? Math.round((delivered / settled) * 1000) / 10 : null,
    avgDurationMs:
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null,
    maxDurationMs: durations.length > 0 ? Math.max(...durations) : null,
  };
}

export function useChampionsDeliveries(page: number, status: ChampionsStatusFilter) {
  const { rolesLoaded, isAdmin } = useAuth();
  const enabled = rolesLoaded && Boolean(isAdmin);

  const list = useQuery({
    queryKey: ['champions-deliveries', page, status],
    enabled,
    refetchInterval: 30_000,
    queryFn: async () => {
      let q = supabase
        .from('webhook_dispatcher_log')
        .select(
          'id, trigger_event, quote_id, quote_status, delivery_status, http_status, duration_ms, error_message, fired_at',
          { count: 'exact' },
        )
        .order('fired_at', { ascending: false })
        .range(page * CHAMPIONS_PAGE_SIZE, page * CHAMPIONS_PAGE_SIZE + CHAMPIONS_PAGE_SIZE - 1);
      if (status !== 'all') q = q.eq('delivery_status', status);
      const { data, count, error } = await q;
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
      return { rows: (data ?? []) as ChampionsDeliveryRow[], count: count ?? 0 };
    },
  });

  const stats = useQuery({
    queryKey: ['champions-deliveries-stats'],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - CHAMPIONS_STATS_WINDOW_HOURS * 3_600_000).toISOString();
      const { data, error } = await supabase
        .from('webhook_dispatcher_log')
        .select('delivery_status, duration_ms')
        .gte('fired_at', since)
        .limit(STATS_ROW_CAP);
      if (error) throw error;
      return summarizeChampionsDeliveries(data ?? []);
      return summarizeChampionsDeliveries((data ?? []) as StatsRow[]);
    },
  });

  return { list, stats, enabled };
}
