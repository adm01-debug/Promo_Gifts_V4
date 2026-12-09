/**
 * Verificações step-up (concluídas e falhas) lidas de `step_up_audit_log`
 * via RPC `get_step_up_audit` (SECURITY INVOKER: a RLS limita a dev ou ao próprio usuário).
 * Complementa `useStepUpAttempts`, que lê só as negações FULL de `admin_audit_log`.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface StepUpVerificationRow {
  id: string;
  user_id: string | null;
  action: string | null;
  event_type: string;
  target_ref: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  actor_email: string | null;
  actor_name: string | null;
}

export interface StepUpVerificationFilters {
  userQuery: string;
  eventType: string; // 'all' ou o valor exato de event_type
}

export const STEP_UP_VERIFICATIONS_LIMIT = 100;

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

/** Normaliza o JSON devolvido pela RPC (array de linhas de step_up_audit_log). */
export function parseStepUpAudit(raw: unknown): StepUpVerificationRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => ({
      id: String(r.id ?? ''),
      user_id: str(r.user_id),
      action: str(r.action),
      event_type: String(r.event_type ?? ''),
      target_ref: str(r.target_ref),
      ip_address: str(r.ip_address),
      user_agent: str(r.user_agent),
      created_at: String(r.created_at ?? ''),
      actor_email: null,
      actor_name: null,
    }));
}

export function filterStepUpVerifications(
  rows: StepUpVerificationRow[],
  filters: StepUpVerificationFilters,
): StepUpVerificationRow[] {
  const q = filters.userQuery.trim().toLowerCase();
  return rows.filter((r) => {
    if (filters.eventType !== 'all' && r.event_type !== filters.eventType) return false;
    if (!q) return true;
    return [r.actor_email, r.actor_name, r.user_id].some((v) => v?.toLowerCase().includes(q));
  });
}

export function stepUpVerificationsToCsv(rows: StepUpVerificationRow[]): string {
  const headers = [
    'created_at',
    'event_type',
    'action',
    'actor_email',
    'actor_name',
    'user_id',
    'target_ref',
    'ip_address',
    'user_agent',
  ];
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.created_at,
        r.event_type,
        r.action,
        r.actor_email,
        r.actor_name,
        r.user_id,
        r.target_ref,
        r.ip_address,
        r.user_agent,
      ]
        .map(esc)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function useStepUpVerifications(
  userId?: string | null,
  limit = STEP_UP_VERIFICATIONS_LIMIT,
) {
  return useQuery<StepUpVerificationRow[]>({
    queryKey: ['step-up-audit', userId ?? null, limit],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_step_up_audit', {
        _user_id: userId ?? undefined,
        _limit: limit,
      });
      if (error) throw error;
      const rows = parseStepUpAudit(data);

      const userIds = Array.from(
        new Set(
          rows
            .map((r) => r.user_id)
            .filter((id): id is string => typeof id === 'string' && id !== ''),
        ),
      );
      if (userIds.length === 0) return rows;

      // Enriquecimento best-effort: sem perfil a linha ainda mostra o user_id.
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, email, full_name')
        .in('user_id', userIds);
      const byUser = new Map((profiles ?? []).map((p) => [p.user_id!, p] as const));
      return rows.map((r) => {
        const p = r.user_id ? byUser.get(r.user_id) : undefined;
        return { ...r, actor_email: p?.email ?? null, actor_name: p?.full_name ?? null };
      });
    },
    staleTime: 30_000,
  });
}
