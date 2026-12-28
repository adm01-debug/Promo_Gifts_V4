/**
 * CapacityForecastCard — "Capacidade do banco" em /admin/observabilidade.
 *
 * Tabela métrica / atual / crescimento por dia / projeção em 90 dias / status, mais o tamanho do
 * banco, lida da RPC `fn_capacity_forecast` (useCapacityForecast).
 */
import type { ReactElement } from 'react';
import { useCapacityForecast } from '@/hooks/admin/useCapacityForecast';
import {
  CAPACITY_DAYS_AHEAD,
  capacityLevel,
  capacityMetricLabel,
  capacityStatusText,
  formatGrowthPerDay,
  isDatabaseSizeRow,
  type CapacityLevel,
} from '@/lib/ops/capacity-forecast';
import { toErrorMessage } from '@/lib/to-error-message';

const LEVEL_CLASS: Record<CapacityLevel, string> = {
  ok: 'bg-green-100 text-green-800',
  warn: 'bg-amber-100 text-amber-800',
  info: 'bg-blue-100 text-blue-800',
};

const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

function formatDay(iso: string | null): string {
  const match = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
}

export function CapacityForecastCard(): ReactElement {
  const { data, isLoading, isError, error, refetch, isRefetching } = useCapacityForecast();
  const rows = data ?? [];
  const sizeRow = rows.find(isDatabaseSizeRow);
  const projectionRows = rows.filter((row) => !isDatabaseSizeRow(row));

  return (
    <section data-testid="section-capacity" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          💾 Capacidade do banco
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            · projeção de {CAPACITY_DAYS_AHEAD} dias
          </span>
        </h2>
        <button
          type="button"
          onClick={() => {
            refetch().catch(() => undefined);
          }}
          disabled={isRefetching}
          className="rounded border bg-card px-3 py-1 text-sm shadow-sm hover:bg-muted disabled:opacity-50"
        >
          {isRefetching ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      {isLoading && (
        <p className="text-sm text-muted-foreground">Carregando previsão de capacidade...</p>
      )}

      {isError && (
        <p
          role="alert"
          className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600"
        >
          Não foi possível carregar a previsão de capacidade: {toErrorMessage(error)}
        </p>
      )}

      {!isLoading && !isError && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          A previsão de capacidade não devolveu nenhuma métrica.
        </p>
      )}

      {sizeRow && (
        <div className="rounded border bg-card p-3 text-sm">
          <div className="text-muted-foreground">Tamanho do banco</div>
          <div className="text-lg font-semibold" data-testid="capacity-db-size">
            {nf.format(sizeRow.current_value)} MB
          </div>
        </div>
      )}

      {projectionRows.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <table className="min-w-full text-sm" data-testid="capacity-table">
            <thead className="bg-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Métrica</th>
                <th className="px-3 py-2 text-right">Atual</th>
                <th className="px-3 py-2 text-right">Crescimento/dia</th>
                <th className="px-3 py-2 text-right">Projeção</th>
                <th className="px-3 py-2 text-right">Em</th>
                <th className="px-3 py-2 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {projectionRows.map((row) => (
                <tr key={row.metric} className="hover:bg-muted">
                  <td className="px-3 py-2">{capacityMetricLabel(row.metric)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {nf.format(row.current_value)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatGrowthPerDay(row.growth_per_day)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {nf.format(row.projected_value)}
                  </td>
                  <td className="px-3 py-2 text-right text-xs text-muted-foreground">
                    {formatDay(row.projection_date)}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${LEVEL_CLASS[capacityLevel(row.status)]}`}
                    >
                      {capacityStatusText(row.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
