/**
 * useWebhookOutbox — painel da fila de webhooks de saída (`webhook_outbox`).
 *
 * A tabela tem policy `webhook_outbox_service_only` (SELECT direto bloqueado),
 * então tudo passa por RPCs de admin (guarda is_admin_or_above dentro da função):
 *  - fn_admin_webhook_outbox_overview → contagem por status + itens (sem payload)
 *  - fn_admin_webhook_outbox_requeue  → dead_letter/failed volta para pending
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { useAuth } from '@/contexts/AuthContext';

export type OutboxStatus = 'dead_letter' | 'failed' | 'pending' | 'processing' | 'sent';

export interface OutboxItem {
  id: string;
  event: string;
  status: OutboxStatus;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  next_attempt_at: string;
  sent_at: string | null;
  created_at: string;
}

export interface OutboxOverview {
  counts: Partial<Record<OutboxStatus, number>>;
  oldest_pending_at: string | null;
  items: OutboxItem[];
}

export const OUTBOX_STATUSES: ReadonlyArray<OutboxStatus> = [
  'pending',
  'processing',
  'sent',
  'failed',
  'dead_letter',
];

/** Só dead_letter/failed podem ser reenfileirados (mesma regra da RPC). */
export const canRequeue = (status: OutboxStatus): boolean =>
  status === 'dead_letter' || status === 'failed';

export function useWebhookOutbox(status: OutboxStatus | 'all') {
  const { rolesLoaded, isAdmin } = useAuth();
  return useQuery<OutboxOverview>({
    queryKey: ['webhook-outbox-overview', status],
    enabled: rolesLoaded && Boolean(isAdmin),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await untypedRpc('fn_admin_webhook_outbox_overview', {
        _status: status === 'all' ? null : status,
        _limit: 50,
      });
      if (error) throw error;
      const o: Partial<OutboxOverview> = data && typeof data === 'object' ? data : {};
      const o = (data ?? {}) as Partial<OutboxOverview>;
      return {
        counts: o.counts ?? {},
        oldest_pending_at: o.oldest_pending_at ?? null,
        items: o.items ?? [],
      };
    },
  });
}

export function useRequeueWebhookOutbox() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await untypedRpc('fn_admin_webhook_outbox_requeue', { _id: id });
      if (error) throw error;
      return data === true;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['webhook-outbox-overview'] }),
  });
}
