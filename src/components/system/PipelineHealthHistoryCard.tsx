/**
 * PipelineHealthHistoryCard — histórico do health check do pipeline em /admin/status (DevRoute):
 * linha do tempo das últimas 48 h (críticos/avisos por execução) e os checks CRITICAL/WARNING da
 * execução mais recente. Fonte: pipeline_health_log via RPC dev-only.
 */
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { usePipelineHealthHistory } from '@/hooks/admin/usePipelineHealthHistory';
import { failingChecksOfLatest, timelineLastHours } from '@/lib/system/pipeline-observability';
import { cn } from '@/lib/utils';

function fmtHour(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PipelineHealthHistoryCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = usePipelineHealthHistory();

  const timeline = data
    ? timelineLastHours(data, 48).map((r) => ({ ...r, hora: fmtHour(r.checked_at) }))
    : [];
  const failing = data ? failingChecksOfLatest(data) : [];
  const latest = data && data.length > 0 ? data[0] : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5" />
            Health check do pipeline: últimas 48 h
            {latest && latest.critical_count > 0 && (
              <Badge className="border-destructive/30 bg-destructive/15 text-destructive">
                {latest.critical_count} crítico(s) agora
              </Badge>
            )}
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Atualizar
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Verificação automática a cada 4 horas (pipeline_health_log, guarda 7 dias).
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <Skeleton className="h-48 w-full" data-testid="health-history-loading" />}

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao ler o histórico do health check:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma verificação registrada ainda.</p>
        )}

        {data && data.length > 0 && (
          <>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={timeline}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="hora" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="critical_count"
                  name="Críticos"
                  stroke="hsl(var(--destructive))"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="warning_count"
                  name="Avisos"
                  stroke="hsl(var(--primary))"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>

            <div>
              <p className="mb-1 text-sm font-medium text-muted-foreground">
                Pendências da última execução ({latest ? fmtHour(latest.checked_at) : '—'})
              </p>
              {failing.length === 0 ? (
                <p className="text-sm text-muted-foreground">Todos os checks estão OK.</p>
              ) : (
                failing.map((c) => (
                  <div
                    key={c.check}
                    className="flex items-center justify-between gap-3 border-b border-muted/40 py-1.5 text-sm last:border-0"
                  >
                    <span className="font-mono text-xs">{c.check}</span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-muted-foreground">
                        {c.value ?? '—'} (meta {c.target ?? 0})
                      </span>
                      <Badge
                        className={
                          c.status === 'CRITICAL'
                            ? 'border-destructive/30 bg-destructive/15 text-destructive'
                            : 'border-yellow-500/40 bg-yellow-500/10 text-yellow-600'
                        }
                      >
                        {c.status}
                      </Badge>
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
