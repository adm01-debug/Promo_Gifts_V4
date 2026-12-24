import { Gauge } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toErrorMessage } from '@/lib/to-error-message';
import {
  formatVitalValue,
  sortVitals,
  vitalLabel,
  vitalTone,
  type VitalTone,
} from '@/lib/telemetry/webVitalsView';
import type { WebVitalRow } from '@/pages/admin/telemetry/useAppHealth';

const TONE_LABEL: Record<VitalTone, string> = {
  good: 'bom',
  'needs-improvement': 'atenção',
  poor: 'ruim',
  unknown: 'sem dado',
};

const TONE_VARIANT: Record<VitalTone, 'default' | 'destructive' | 'outline' | 'secondary'> = {
  good: 'secondary',
  'needs-improvement': 'outline',
  poor: 'destructive',
  unknown: 'outline',
};

interface WebVitalsCardProps {
  rows: WebVitalRow[] | undefined;
  isLoading: boolean;
  error?: unknown;
}

/** Web Vitals reais dos usuários (p75 de LCP/INP/CLS/TTFB) na janela escolhida em Saúde da Aplicação. */
export function WebVitalsCard({ rows, isLoading, error }: WebVitalsCardProps) {
  const sorted = sortVitals(rows ?? []);

  return (
    <Card data-testid="web-vitals-card">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Gauge className="h-4 w-4 text-primary" />
          Web Vitals (p75 LCP/INP/CLS)
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Medido nos navegadores de quem usa o sistema, em amostra de 10% e só com a instrumentação
          ativa.
        </p>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-3">
            <Skeleton className="h-20 w-full" />
          </div>
        ) : error ? (
          <p role="alert" className="p-3 text-sm text-destructive">
            Não foi possível carregar os Web Vitals: {toErrorMessage(error)}
          </p>
        ) : sorted.length === 0 ? (
          <p className="p-3 text-center text-sm text-muted-foreground">Sem amostras na janela</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40">
                <tr className="text-left">
                  <th className="px-2 py-1.5">Métrica</th>
                  <th className="px-2 py-1.5 text-right">p75</th>
                  <th className="px-2 py-1.5 text-right">Amostras</th>
                  <th className="px-2 py-1.5 text-right">% bom</th>
                  <th className="px-2 py-1.5 text-right">Estado</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => {
                  const tone = vitalTone(row.name, row.p75);
                  return (
                    <tr key={row.name} className="border-t border-border/40">
                      <td className="px-2 py-1.5 font-medium">{vitalLabel(row.name)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {formatVitalValue(row.name, row.p75)}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{row.total}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {row.good_pct === null || row.good_pct === undefined
                          ? '—'
                          : `${row.good_pct}%`}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <Badge variant={TONE_VARIANT[tone]}>{TONE_LABEL[tone]}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
