/**
 * Contadores da janela (muito lentas / lentas / erros / média) e "Tabelas Mais
 * Problemáticas" de /admin/telemetria.
 *
 * Extraído de AdminTelemetriaPage sem mudança de comportamento: o JSX e as
 * classes são os mesmos, os dados continuam vindo de `useTelemetryData` na
 * página e descem por prop.
 */
import type { ReactElement } from 'react';
import { AlertTriangle, Clock, Database, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDuration, type TableStat } from '@/pages/admin/telemetry/useTelemetryData';

export interface TelemetryStats {
  verySlow: number;
  slow: number;
  errors: number;
  avgDuration: number;
}

interface TelemetryStatsSectionProps {
  stats: TelemetryStats;
  topOffenders: TableStat[];
}

export function TelemetryStatsSection({
  stats,
  topOffenders,
}: TelemetryStatsSectionProps): ReactElement {
  return (
    <>
      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          {
            icon: AlertTriangle,
            color: 'destructive',
            value: stats.verySlow,
            label: 'Muito Lentas (>8s)',
          },
          { icon: Clock, color: 'warning', value: stats.slow, label: 'Lentas (>3s)' },
          { icon: Zap, color: 'destructive', value: stats.errors, label: 'Erros' },
          {
            icon: Database,
            color: 'primary',
            value: formatDuration(stats.avgDuration),
            label: 'Média de duração',
          },
        ].map(({ icon, color, value, label }) => {
          const IconComponent = icon;

          return (
            <Card key={label}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className={`rounded-lg p-2 bg-${color}/10`}>
                  <IconComponent className={`h-5 w-5 text-${color}`} />
                </div>
                <div>
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Top Offenders */}
      {topOffenders.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4" />
              Tabelas Mais Problemáticas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {topOffenders.map((s) => (
                <div key={s.name} className="rounded-lg border border-border/50 bg-muted/30 p-3">
                  <p className="truncate font-mono text-sm font-medium" title={s.name}>
                    {s.name}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{s.count}× alertas</span>
                    <span className="text-xs text-destructive">max {formatDuration(s.maxMs)}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    média: {formatDuration(Math.round(s.totalMs / s.count))}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
