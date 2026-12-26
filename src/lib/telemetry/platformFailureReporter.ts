/**
 * Escritor das falhas de plataforma (503 / cold start) das chamadas a edge functions.
 *
 * Chama a RPC `record_platform_failure` (grava em query_telemetry com `user_id = auth.uid()`),
 * que alimenta o painel de falhas 503/cold start em /admin/telemetria
 * (usePlatformFailureMetrics -> get_platform_failure_metrics).
 *
 * Regras:
 *  - fire-and-forget: nunca lança nem atrasa o caller;
 *  - respeita o kill-switch global da instrumentação (instrumentationControl);
 *  - throttle: no máximo 1 registro por operação a cada 30 s e 20 por minuto por aba.
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { toErrorMessage } from '@/lib/to-error-message';
import { isInstrumentationPaused } from './instrumentationControl';

export interface PlatformFailureReport {
  operation: string;
  table?: string;
  rpcName?: string;
  durationMs: number;
  errorMessage?: string;
  is503: boolean;
  isColdStart: boolean;
  retryCount: number;
}

export const PER_OPERATION_INTERVAL_MS = 30_000;
export const MAX_PER_MINUTE = 20;
const MINUTE_MS = 60_000;
const MAX_MESSAGE_LENGTH = 300;

const lastByOperation = new Map<string, number>();
let minuteWindow: number[] = [];

function allow(operation: string, now: number): boolean {
  const last = lastByOperation.get(operation);
  if (last !== undefined && now - last < PER_OPERATION_INTERVAL_MS) return false;
  minuteWindow = minuteWindow.filter((ts) => now - ts < MINUTE_MS);
  if (minuteWindow.length >= MAX_PER_MINUTE) return false;
  lastByOperation.set(operation, now);
  minuteWindow.push(now);
  return true;
}

/**
 * Registra uma falha de plataforma. Retorna `true` quando a chamada à RPC foi disparada
 * (útil em testes); `false` quando foi descartada por kill-switch ou throttle.
 */
export function reportPlatformFailure(report: PlatformFailureReport): boolean {
  try {
    if (isInstrumentationPaused()) return false;
    if (!allow(report.operation, Date.now())) return false;

    Promise.resolve(
      supabase.rpc('record_platform_failure', {
        p_operation: report.operation,
        p_table: report.table,
        p_rpc_name: report.rpcName,
        p_duration_ms: Math.max(0, Math.round(report.durationMs)),
        p_error_message: report.errorMessage?.slice(0, MAX_MESSAGE_LENGTH),
        p_is_503: report.is503,
        p_is_cold_start: report.isColdStart,
        p_retry_count: Math.max(0, Math.round(report.retryCount)),
      }),
    )
      .then((result) => {
        const error = (result as { error?: { message?: string } | null } | null)?.error;
        if (error) logger.warn(`[platform-failure] RPC recusou o registro: ${error.message ?? ''}`);
      })
      .catch((e: unknown) => {
        logger.warn(`[platform-failure] falha ao registrar: ${toErrorMessage(e)}`);
      });
    return true;
  } catch (e) {
    logger.warn(`[platform-failure] erro inesperado: ${toErrorMessage(e)}`);
    return false;
  }
}

/** Zera o estado do throttle. @internal só para testes. */
export function resetPlatformFailureReporterForTests(): void {
  lastByOperation.clear();
  minuteWindow = [];
}
