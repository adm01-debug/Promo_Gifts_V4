/**
 * MedallionCoverageDrift — quedas de cobertura (últimos 7 dias) e tendência de 30 dias do
 * pipeline Medallion, dentro do MedallionPipelineCard.
 *
 * Dados: `regressions` (fn_check_coverage_regression) e `history` (medallion_coverage_snapshots)
 * devolvidos por fn_dev_medallion_health.
 */
import { CheckCircle2, TrendingDown } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import {
  buildCoverageTrend,
  formatTrendDay,
  regressionSeverity,
  regressionsOverall,
  type CoverageHistoryPoint,
  type CoverageRegressionRow,
} from '@/lib/ops/medallion-coverage';
import { cn } from '@/lib/utils';

const LINE_COLORS = ['#b45309', '#64748b', '#ca8a04', '#2563eb', '#16a34a'];

const SEVERITY_CLASS = {
  critical: 'border-destructive/30 bg-destructive/20 text-destructive',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-600',
} as const;

function pct(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)}%`;
}

export function MedallionCoverageDrift({
  regressions,
  history,
}: {
  regressions: CoverageRegressionRow[];
  history: CoverageHistoryPoint[];
}) {
  const overall = regressionsOverall(regressions);
  const trend = buildCoverageTrend(history);

  return (
    <div className="space-y-6" data-testid="medallion-coverage-drift">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            Quedas de cobertura (últimos 7 dias)
          </p>
          {overall === 'ok' ? (
            <Badge className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="mr-1 h-3 w-3" />
              sem quedas
            </Badge>
          ) : (
            <Badge className={SEVERITY_CLASS[overall]}>
              <TrendingDown className="mr-1 h-3 w-3" />
              {regressions.length} {regressions.length === 1 ? 'queda' : 'quedas'}
            </Badge>
          )}
        </div>
        {regressions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma queda acima de 2 pontos em relação ao máximo dos últimos 7 dias.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="medallion-regressions-table">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">Fornecedor</th>
                  <th className="py-2 pr-2 font-medium">Camada</th>
                  <th className="py-2 pr-2 font-medium">Métrica</th>
                  <th className="py-2 pr-2 text-right font-medium">Máximo 7d</th>
                  <th className="py-2 pr-2 text-right font-medium">Atual</th>
                  <th className="py-2 text-right font-medium">Queda</th>
                </tr>
              </thead>
              <tbody>
                {regressions.map((row, i) => (
                  <tr
                    key={`${row.fornecedor}-${row.camada}-${row.metrica}-${i}`}
                    className="border-b border-muted/40 last:border-0"
                    data-severity={regressionSeverity(row.queda_pp)}
                  >
                    <td className="py-2 pr-2 font-medium">{row.fornecedor}</td>
                    <td className="py-2 pr-2">{row.camada}</td>
                    <td className="py-2 pr-2">{row.metrica}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{pct(row.maximo_7d)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{pct(row.atual)}</td>
                    <td className="py-2 text-right">
                      <Badge className={cn(SEVERITY_CLASS[regressionSeverity(row.queda_pp)])}>
                        -{row.queda_pp.toFixed(1)} pp
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          Cobertura média por camada (30 dias)
        </p>
        {trend.points.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ainda sem fotos diárias de cobertura (o cron medallion-coverage-daily roda às 03:37
            UTC).
          </p>
        ) : (
          <div className="h-48 w-full" data-testid="medallion-trend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend.points}>
                <XAxis dataKey="dia" tickFormatter={formatTrendDay} tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                <Tooltip
                  labelFormatter={(label) => formatTrendDay(String(label))}
                  formatter={(value) => `${Number(value).toFixed(1)}%`}
                />
                {trend.camadas.map((camada, index) => (
                  <Line
                    key={camada}
                    type="monotone"
                    dataKey={camada}
                    name={camada}
                    stroke={LINE_COLORS[index % LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
