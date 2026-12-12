/**
 * ImageCoverageTrendCard — evolução diária do buraco de imagens do catálogo (/admin/status), lida
 * de `qa_image_coverage_log` (foto horária do cron qa-image-coverage-hourly). Mostra produtos
 * "Críticos" e "Sem normalização" (último valor de cada dia) e a variação contra 7 dias atrás.
 */
import { AlertTriangle, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useImageCoverageTrend } from '@/hooks/admin/useImageCoverageTrend';
import { variationVsDaysAgo, type CoverageDailyPoint } from '@/lib/system/media-health';
import { cn } from '@/lib/utils';

function Variation({
  label,
  points,
  field,
}: {
  label: string;
  points: CoverageDailyPoint[];
  field: 'critico' | 'semNormalizacao';
}) {
  const v = variationVsDaysAgo(points, field, 7);
  const last = points[points.length - 1];
  const Icon = v && v.delta < 0 ? TrendingDown : TrendingUp;
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{(last?.[field] ?? 0).toLocaleString('pt-BR')}</p>
      {v ? (
        <p
          className={cn(
            'flex items-center gap-1 text-xs',
            v.delta < 0
              ? 'text-primary'
              : v.delta > 0
                ? 'text-destructive'
                : 'text-muted-foreground',
          )}
        >
          <Icon className="h-3 w-3" />
          {v.delta > 0 ? '+' : ''}
          {v.delta.toLocaleString('pt-BR')} vs. 7 dias atrás
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">sem base de comparação</p>
      )}
    </div>
  );
}

export function ImageCoverageTrendCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = useImageCoverageTrend();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <TrendingDown className="h-5 w-5" />
            Cobertura de imagens: últimos 30 dias
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          O buraco de imagens está fechando ou crescendo? Último valor de cada dia.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <Skeleton className="h-48 w-full" data-testid="coverage-trend-loading" />}
        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao ler o histórico de cobertura:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}
        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Ainda sem histórico.</p>
        )}
        {data && data.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Variation label="Críticos" points={data} field="critico" />
              <Variation label="Sem normalização" points={data} field="semNormalizacao" />
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 10 }}
                  tickFormatter={(d: string) => d.slice(5)}
                />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="critico"
                  name="Críticos"
                  stroke="hsl(var(--destructive))"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="semNormalizacao"
                  name="Sem normalização"
                  stroke="hsl(var(--primary))"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}
