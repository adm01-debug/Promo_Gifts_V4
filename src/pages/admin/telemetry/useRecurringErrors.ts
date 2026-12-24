import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { untypedRpc } from '@/lib/supabase-untyped';

/** Limiar padrão do runbook (mais de 100 ocorrências da mesma mensagem na última hora). */
export const DEFAULT_MIN_OCCURRENCES = 100;

export interface RecurringError {
  source: 'frontend_telemetry' | 'query_telemetry';
  message: string;
  occurrences: number;
  first_seen: string;
  last_seen: string;
}

/** Limiar mínimo 1 (inteiro); valor inválido volta ao padrão. Espelha o clamp do RPC. */
export function normalizeMinOccurrences(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MIN_OCCURRENCES;
  return Math.max(1, Math.trunc(value));
}

function isRecurringError(value: unknown): value is RecurringError {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'source' in value &&
    (value.source === 'query_telemetry' || value.source === 'frontend_telemetry') &&
    'message' in value &&
    typeof value.message === 'string' &&
    // bigint do Postgres chega como number (ou string, dependendo do driver)
    'occurrences' in value &&
    Number.isFinite(Number(value.occurrences)) &&
    'first_seen' in value &&
    typeof value.first_seen === 'string' &&
    'last_seen' in value &&
    typeof value.last_seen === 'string'
  );
}

/** Valida a forma do RPC e normaliza `occurrences` para number. */
export function parseRecurringErrors(data: unknown): RecurringError[] {
  if (data === null || data === undefined) return [];
  if (!Array.isArray(data) || !data.every(isRecurringError)) {
    throw new Error('Resposta inesperada de admin_recurring_errors_last_hour');
  }
  return data.map((row) => ({ ...row, occurrences: Number(row.occurrences) }));
}

/**
 * Erros que se repetem na última hora (query_telemetry + frontend_telemetry), via RPC admin-only
 * `admin_recurring_errors_last_hour` (migration 20261209190002). Auto-refresh a cada 60s, mesmo
 * guard `rolesLoaded && isAdmin` de useErrorCounters.
 */
export function useRecurringErrors(minOccurrences: number = DEFAULT_MIN_OCCURRENCES) {
  const { rolesLoaded, isAdmin } = useAuth();
  const min = normalizeMinOccurrences(minOccurrences);

  return useQuery({
    queryKey: ['admin', 'recurring-errors-last-hour', min],
    queryFn: async () => {
      const { data, error } = await untypedRpc('admin_recurring_errors_last_hour', {
        _min_occurrences: min,
      });
      if (error) throw new Error(error.message);
      return parseRecurringErrors(data);
    },
    enabled: rolesLoaded && Boolean(isAdmin),
    refetchInterval: 60_000,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
