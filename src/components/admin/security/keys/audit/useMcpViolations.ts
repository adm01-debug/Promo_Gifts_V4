/**
 * useMcpViolations
 *
 * Lê `mcp_access_violations` (tentativas bloqueadas de emitir, atualizar, girar ou revogar
 * chaves MCP, gravadas pelas edges mcp-keys-* via record_mcp_access_violation).
 * Leitura só para admin (policy "Admins read mcp violations", sem DDL).
 *
 * - Lista paginada (50) com filtros de motivo, período e usuário aplicados no banco.
 * - Resumo das últimas 24h (total, por motivo, IPs mais frequentes) calculado no cliente.
 * - `validation_failed` é tratado como "ruído" (corpo inválido), separado dos sinais de
 *   autenticação (`missing_jwt`, `invalid_jwt` e demais).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export const VIOLATIONS_PAGE_SIZE = 50;
export const NOISE_REASON = 'validation_failed';

export type ViolationPeriod = '7d' | '24h' | '30d' | 'all';
/** 'all' = todos, 'signal' = tudo menos o ruído, ou um motivo exato. */
export type ViolationReasonFilter = string;

export interface ViolationFilters {
  reason: ViolationReasonFilter;
  period: ViolationPeriod;
  /** UUID exato do usuário (vazio = todos). */
  userId: string;
  page: number;
}

export interface McpViolationRow {
  id: string;
  created_at: string;
  reason: string;
  source: string;
  operation: string | null;
  user_id: string | null;
  ip_address: string | null;
  target_key_id: string | null;
  request_id: string | null;
  user_agent: string | null;
  actor_email: string | null;
  key_name: string | null;
  key_prefix: string | null;
}

export interface ViolationsPage {
  rows: McpViolationRow[];
  total: number;
}

export interface ViolationsSummary {
  total24h: number;
  noise24h: number;
  signal24h: number;
  byReason: Array<{ reason: string; count: number }>;
  topIps: Array<{ ip: string; count: number }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERIOD_MS: Record<Exclude<ViolationPeriod, 'all'>, number> = {
  '24h': 24 * 3600_000,
  '7d': 7 * 24 * 3600_000,
  '30d': 30 * 24 * 3600_000,
};

export function isValidUserId(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function periodStart(period: ViolationPeriod, now: number = Date.now()): string | null {
  if (period === 'all') return null;
  return new Date(now - PERIOD_MS[period]).toISOString();
}

/** Agrega as linhas das últimas 24h (função pura, testável). */
export function summarizeViolations(
  rows: ReadonlyArray<{ reason: string; ip_address: string | null }>,
  topN = 5,
): ViolationsSummary {
  const reasons = new Map<string, number>();
  const ips = new Map<string, number>();
  for (const r of rows) {
    reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
    if (r.ip_address) ips.set(r.ip_address, (ips.get(r.ip_address) ?? 0) + 1);
  }
  const noise = reasons.get(NOISE_REASON) ?? 0;
  return {
    total24h: rows.length,
    noise24h: noise,
    signal24h: rows.length - noise,
    byReason: [...reasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    topIps: [...ips.entries()]
      .map(([ip, count]) => ({ ip, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, topN),
  };
}

type RawViolation = Omit<McpViolationRow, 'actor_email' | 'key_name' | 'key_prefix'>;

const COLUMNS =
  'id, created_at, reason, source, operation, user_id, ip_address, target_key_id, request_id, user_agent';

async function fetchViolationsPage(filters: ViolationFilters): Promise<ViolationsPage> {
  const from = filters.page * VIOLATIONS_PAGE_SIZE;
  let q = supabase
    .from('mcp_access_violations')
    .select(COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + VIOLATIONS_PAGE_SIZE - 1);

  if (filters.reason === 'signal') q = q.neq('reason', NOISE_REASON);
  else if (filters.reason !== 'all') q = q.eq('reason', filters.reason);

  const since = periodStart(filters.period);
  if (since) q = q.gte('created_at', since);
  if (filters.userId.trim()) q = q.eq('user_id', filters.userId.trim());

  const { data, error, count } = await q;
  if (error) throw error;

  const raw = (data ?? []) as unknown as RawViolation[];
  const userIds = [...new Set(raw.map((r) => r.user_id).filter((v): v is string => !!v))];
  const keyIds = [...new Set(raw.map((r) => r.target_key_id).filter((v): v is string => !!v))];

  const emails = new Map<string, string>();
  const keys = new Map<string, { name: string | null; prefix: string | null }>();
  const [profilesRes, keysRes] = await Promise.all([
    userIds.length
      ? supabase.from('profiles').select('user_id, email').in('user_id', userIds)
      : Promise.resolve({ data: [], error: null }),
    keyIds.length
      ? supabase.from('mcp_api_keys').select('id, name, key_prefix').in('id', keyIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (profilesRes.error) {
    logger.warn('[useMcpViolations] e-mails dos usuários indisponíveis:', profilesRes.error);
  } else {
    for (const p of (profilesRes.data ?? []) as Array<{ user_id: string; email: string | null }>) {
      if (p.email) emails.set(p.user_id, p.email);
    }
  }
  if (keysRes.error) {
    logger.warn('[useMcpViolations] nomes das chaves indisponíveis:', keysRes.error);
  } else {
    for (const k of (keysRes.data ?? []) as Array<{
      id: string;
      name: string | null;
      key_prefix: string | null;
    }>) {
      keys.set(k.id, { name: k.name, prefix: k.key_prefix });
    }
  }

  return {
    total: count ?? raw.length,
    rows: raw.map((r) => ({
      ...r,
      actor_email: r.user_id ? (emails.get(r.user_id) ?? null) : null,
      key_name: r.target_key_id ? (keys.get(r.target_key_id)?.name ?? null) : null,
      key_prefix: r.target_key_id ? (keys.get(r.target_key_id)?.prefix ?? null) : null,
    })),
  };
}

async function fetchViolationsSummary(): Promise<ViolationsSummary> {
  const since = periodStart('24h')!;
  const { data, error } = await supabase
    .from('mcp_access_violations')
    .select('reason, ip_address')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(5000);
  if (error) throw error;
  return summarizeViolations((data ?? []) as Array<{ reason: string; ip_address: string | null }>);
}

export function useMcpViolations(filters: ViolationFilters) {
  return useQuery({
    queryKey: ['mcp-access-violations', filters],
    queryFn: () => fetchViolationsPage(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useMcpViolationsSummary() {
  return useQuery({
    queryKey: ['mcp-access-violations-summary'],
    queryFn: fetchViolationsSummary,
    staleTime: 60_000,
  });
}
