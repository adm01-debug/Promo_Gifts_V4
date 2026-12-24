/**
 * Leitura e classificação do uso de conexões do banco (db_connection_snapshots).
 *
 * Fonte: RPC dev-gated `fn_dev_ops_connection_health(_minutes)`
 * (supabase/migrations/20261209050001_fn_dev_ops_connection_health.sql). Módulo puro
 * (sem React, sem Supabase) para ser testável direto.
 */
import type { InfraStatus } from '@/lib/ops/infra-telemetry';

export interface ConnectionSnapshot {
  captured_at: string;
  total_conns: number | null;
  active_conns: number | null;
  idle_in_tx_conns: number | null;
  max_conns: number | null;
  usage_pct: number | null;
  top_users: unknown;
  alert_sent: boolean | null;
}

export interface ConnectionHealth {
  window_minutes: number;
  latest_captured_at: string | null;
  /** Mais antigo primeiro (ordem do gráfico). */
  snapshots: ConnectionSnapshot[];
}

/** Cortes do card: < 50 ok, 50–75 atenção, >= 75 crítico (a view v_connection_health usa 50/75/90). */
export const CONN_WARN_PCT = 50;
export const CONN_CRITICAL_PCT = 75;

/** Captura mais velha que isto = cron parado ("Sem dado recente"). */
export const CONN_STALE_MINUTES = 15;

export function connectionUsageStatus(usagePct: number | null | undefined): InfraStatus {
  if (usagePct === null || usagePct === undefined || !Number.isFinite(usagePct)) return 'unknown';
  if (usagePct >= CONN_CRITICAL_PCT) return 'critical';
  if (usagePct >= CONN_WARN_PCT) return 'warn';
  return 'ok';
}

/** true quando não há captura ou a última tem mais de `maxAgeMinutes` minutos. */
export function isConnectionDataStale(
  latestCapturedAt: string | null | undefined,
  now: number = Date.now(),
  maxAgeMinutes: number = CONN_STALE_MINUTES,
): boolean {
  if (!latestCapturedAt) return true;
  const parsed = new Date(latestCapturedAt).getTime();
  if (Number.isNaN(parsed)) return true;
  return now - parsed > maxAgeMinutes * 60_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Normaliza o payload da RPC e devolve os snapshots do mais antigo ao mais novo. */
export function parseConnectionHealth(raw: unknown): ConnectionHealth {
  const payload = isRecord(raw) ? raw : {};
  const rows = Array.isArray(payload.snapshots) ? payload.snapshots : [];
  const snapshots = rows
    .flatMap((row): ConnectionSnapshot[] => {
      if (!isRecord(row) || typeof row.captured_at !== 'string') return [];
      return [
        {
          captured_at: row.captured_at,
          total_conns: toNumber(row.total_conns),
          active_conns: toNumber(row.active_conns),
          idle_in_tx_conns: toNumber(row.idle_in_tx_conns),
          max_conns: toNumber(row.max_conns),
          usage_pct: toNumber(row.usage_pct),
          top_users: row.top_users ?? null,
          alert_sent: typeof row.alert_sent === 'boolean' ? row.alert_sent : null,
        },
      ];
    })
    .sort((a, b) => new Date(a.captured_at).getTime() - new Date(b.captured_at).getTime());

  return {
    window_minutes: toNumber(payload.window_minutes) ?? 180,
    latest_captured_at:
      typeof payload.latest_captured_at === 'string' && payload.latest_captured_at !== ''
        ? payload.latest_captured_at
        : null,
    snapshots,
  };
}
