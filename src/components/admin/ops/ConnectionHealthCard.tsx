/**
 * ConnectionHealthCard — "Conexões do banco" em /admin/infra-ops: uso atual (% de max_connections),
 * gráfico das últimas 3 h e aviso "Sem dado recente" quando o cron monitor-connections está parado
 * (db_connection_snapshots, via fn_dev_ops_connection_health).
 */
import type { ReactElement } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MiniSparkline } from '@/components/admin/ops/MiniSparkline';
import { useConnectionHealth } from '@/hooks/admin/useConnectionHealth';
import {
  CONN_STALE_MINUTES,
  connectionUsageStatus,
  isConnectionDataStale,
} from '@/lib/ops/connection-health';
import {
  formatCapturedAt,
  formatCount,
  formatPct,
  type InfraStatus,
} from '@/lib/ops/infra-telemetry';
import { toErrorMessage } from '@/lib/to-error-message';

const PILL_CLASS: Record<InfraStatus, string> = {
  ok: 'bg-emerald-100 text-emerald-800',
  warn: 'bg-amber-100 text-amber-900',
  critical: 'bg-red-100 text-red-800',
  unknown: 'bg-gray-100 text-gray-600',
};

const PILL_LABEL: Record<InfraStatus, string> = {
  ok: 'ok',
  warn: 'atenção',
  critical: 'crítico',
  unknown: 'sem dado',
};

export function ConnectionHealthCard(): ReactElement {
  const { data, isLoading, error, refetch } = useConnectionHealth(180);

  const snapshots = data?.snapshots ?? [];
  const latest = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
  const stale = isConnectionDataStale(data?.latest_captured_at ?? null);
  const status = latest && !stale ? connectionUsageStatus(latest.usage_pct) : 'unknown';

  return (
    <Card data-testid="connection-health-card">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Conexões do banco</CardTitle>
          <p className="text-xs text-gray-500">
            Uso de conexões nas últimas 3 horas — atenção a partir de 50%, crítico a partir de 75%
          </p>
        </div>
        <button
          type="button"
          className="rounded border px-3 py-1 text-sm hover:bg-gray-50"
          onClick={() => {
            refetch().catch(() => undefined);
          }}
        >
          Atualizar
        </button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-gray-500">Carregando conexões…</p>
        ) : error ? (
          <div>
            <p className="text-sm font-medium text-red-700">
              Não foi possível carregar o uso de conexões.
            </p>
            <p className="mt-1 text-xs text-gray-500">{toErrorMessage(error)}</p>
            <p className="mt-2 text-xs text-gray-500">
              A RPC exige papel dev. Se a função ainda não foi aplicada no banco, rode a migration
              20261209050001 pelo workflow de DDL.
            </p>
          </div>
        ) : !data?.latest_captured_at ? (
          <p className="text-sm text-gray-500">
            Nenhuma captura de conexões registrada. O cron monitor-connections grava uma foto por
            execução.
          </p>
        ) : (
          <div className="space-y-3">
            {stale ? (
              <p
                role="status"
                className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              >
                Sem dado recente: a última captura foi em{' '}
                {formatCapturedAt(data.latest_captured_at)} (mais de {CONN_STALE_MINUTES} min). O
                cron monitor-connections está parado.
              </p>
            ) : null}

            {latest && !stale ? (
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold">{formatPct(latest.usage_pct)}</span>
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${PILL_CLASS[status]}`}
                  >
                    {PILL_LABEL[status]}
                  </span>
                </div>
                <p className="text-xs text-gray-500">
                  {formatCount(latest.total_conns)} de {formatCount(latest.max_conns)} conexões ·{' '}
                  {formatCount(latest.active_conns)} ativas · {formatCount(latest.idle_in_tx_conns)}{' '}
                  idle em transação · captura {formatCapturedAt(latest.captured_at)}
                </p>
              </div>
            ) : null}

            {snapshots.length >= 2 ? (
              <MiniSparkline
                values={snapshots.map((snapshot) => snapshot.usage_pct ?? 0)}
                label="Uso de conexões do banco nas últimas 3 horas, em porcentagem"
                width={320}
                height={56}
                min={0}
                max={100}
              />
            ) : !stale ? (
              <p className="text-xs text-gray-500">
                Poucas capturas na janela para desenhar o gráfico.
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
