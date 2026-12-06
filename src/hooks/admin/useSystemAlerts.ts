/**
 * Alertas acionáveis do sistema, lidos da RPC `public.fn_system_alerts_list()`.
 *
 * A view `public.v_system_alerts` já detectava 7 problemas reais em produção e
 * nenhuma tela lia. Ela não pode ser lida direto pelo front: tem SELECT só para
 * `postgres`/`service_role`, é `security_invoker=true` e lê o schema `cron`, onde
 * `authenticated` não tem USAGE — qualquer leitura devolve `42501 permission
 * denied`. A migration 20261206150000 criou a RPC SECURITY DEFINER com o gate
 * `is_admin_or_above` (supervisor+) dentro da função.
 */
import { useQuery } from '@tanstack/react-query';

import { untypedRpc } from '@/lib/supabase-untyped';

export const SYSTEM_ALERTS_QUERY_KEY = ['system-alerts'] as const;

export type AlertSeverity = 'critical' | 'info' | 'warning';

export interface SystemAlertRow {
  codigo: string;
  severidade: string | null;
  mensagem: string | null;
  detalhe: string | null;
  apurado_em: string | null;
}

export interface SystemAlert {
  /** Código do alerta na view (não é único: SUPPLIER_SYNC_STALE sai 1 por fornecedor). */
  codigo: string;
  severidade: AlertSeverity;
  mensagem: string;
  /** Texto livre: ora contagem, ora timestamp, ora diff de schema. Nunca parsear. */
  detalhe: string | null;
  /** Hora da consulta, não do início do problema: a view devolve `now()`. */
  apuradoEm: string | null;
  /** Rota onde o problema se resolve, quando existe uma. */
  acaoHref: string | null;
}

/** Rotas que existem hoje para cada código de alerta. Sem rota → sem link morto. */
const ACAO_POR_CODIGO: Record<string, string> = {
  AI_QUEUE_LOCKED_RESIDUAL: '/admin/consumo-ia',
  AI_QUEUE_STALE: '/admin/consumo-ia',
  CRON_FAIL_RECENT: '/admin/status',
  IMPORT_STALLED: '/admin/cadastros',
  PRODUCTS_NO_IMAGE: '/admin/produtos-sem-foto',
  SCHEMA_DRIFT_DETECTED: '/admin/infra-ops',
  SILVER_PROMOTE_STALLED: '/admin/cadastros',
  STOCK_CRITICAL_LOW: '/estoque',
  SUPPLIER_SYNC_STALE: '/admin/cadastros',
  VSS_NO_PREFERRED: '/admin/cadastros',
};

export function normalizeSeverity(value: string | null): AlertSeverity {
  if (value === 'critical' || value === 'warning') return value;
  return 'info';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * Linhas da RPC sem asserção de tipo (baseline `as <Tipo>`: tipar retorno de
 * RPC). Descarta linha sem `codigo`, que é a chave de tudo no mapeamento.
 */
export function toAlertRows(data: unknown): SystemAlertRow[] {
  if (!Array.isArray(data)) return [];
  const rows: SystemAlertRow[] = [];
  for (const item of data) {
    if (!isRecord(item) || typeof item.codigo !== 'string') continue;
    rows.push({
      codigo: item.codigo,
      severidade: textOrNull(item.severidade),
      mensagem: textOrNull(item.mensagem),
      detalhe: textOrNull(item.detalhe),
      apurado_em: textOrNull(item.apurado_em),
    });
  }
  return rows;
}

export function mapAlert(row: SystemAlertRow): SystemAlert {
  return {
    codigo: row.codigo,
    severidade: normalizeSeverity(row.severidade),
    mensagem: row.mensagem?.trim() || row.codigo,
    detalhe: row.detalhe,
    apuradoEm: row.apurado_em,
    acaoHref: ACAO_POR_CODIGO[row.codigo] ?? null,
  };
}

export interface AlertCounts {
  critical: number;
  warning: number;
  info: number;
}

export function countBySeverity(alerts: SystemAlert[]): AlertCounts {
  const counts: AlertCounts = { critical: 0, warning: 0, info: 0 };
  for (const a of alerts) counts[a.severidade] += 1;
  return counts;
}

const ORDEM: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 };

/** A view já ordena por gravidade; reordenamos no cliente para não depender dela. */
export function sortBySeverity(alerts: SystemAlert[]): SystemAlert[] {
  return [...alerts].sort(
    (a, b) => ORDEM[a.severidade] - ORDEM[b.severidade] || a.codigo.localeCompare(b.codigo),
  );
}

export function useSystemAlerts() {
  return useQuery({
    queryKey: SYSTEM_ALERTS_QUERY_KEY,
    queryFn: async (): Promise<SystemAlert[]> => {
      const { data, error } = await untypedRpc('fn_system_alerts_list');
      if (error) throw error;
      return sortBySeverity(toAlertRows(data).map(mapAlert));
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
  });
}
