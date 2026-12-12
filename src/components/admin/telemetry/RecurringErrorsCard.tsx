/**
 * RecurringErrorsCard — erros que se repetem na última hora (/admin/telemetria).
 * Base para detectar loop de erro / pico de tráfego indevido sem rodar SQL de runbook
 * (docs/runbooks/LOOP_ERRO_TRIGGER.md, PICO_TRAFICO_INDEVIDO.md).
 */
import { useState } from 'react';
import { AlertTriangle, Repeat, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatTime } from '@/pages/admin/telemetry/useTelemetryData';
import {
  DEFAULT_MIN_OCCURRENCES,
  normalizeMinOccurrences,
  useRecurringErrors,
} from '@/pages/admin/telemetry/useRecurringErrors';
import { cn } from '@/lib/utils';

const SOURCE_LABEL = {
  query_telemetry: 'Query',
  frontend_telemetry: 'Front-end',
} as const;

export function RecurringErrorsCard() {
  const [input, setInput] = useState(String(DEFAULT_MIN_OCCURRENCES));
  const [min, setMin] = useState(DEFAULT_MIN_OCCURRENCES);
  const { data, isLoading, isError, error, refetch, isRefetching } = useRecurringErrors(min);

  const applyThreshold = () => {
    const next = normalizeMinOccurrences(Number(input));
    setInput(String(next));
    setMin(next);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Repeat className="h-4 w-4" />
            Erros recorrentes na última hora
            {data !== undefined && data.length > 0 && (
              <Badge className="border-destructive/30 bg-destructive/15 text-destructive">
                {data.length}
              </Badge>
            )}
          </CardTitle>
          <div className="flex items-center gap-2">
            <label htmlFor="recurring-errors-min" className="text-xs text-muted-foreground">
              Mais de
            </label>
            <Input
              id="recurring-errors-min"
              type="number"
              min={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyThreshold();
              }}
              onBlur={applyThreshold}
              className="h-8 w-20 text-xs"
            />
            <span className="text-xs text-muted-foreground">ocorrências</span>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', isRefetching && 'animate-spin')} />
              Atualizar
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="space-y-2" data-testid="recurring-errors-loading">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao buscar erros recorrentes:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              Tentar de novo
            </Button>
          </div>
        )}

        {data?.length === 0 && (
          <p className="py-2 text-sm text-muted-foreground">
            Nenhum erro recorrente na última hora (limiar: mais de {min} ocorrências).
          </p>
        )}

        {data !== undefined && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="p-2 text-left text-xs font-medium text-muted-foreground">
                    Origem
                  </th>
                  <th className="p-2 text-left text-xs font-medium text-muted-foreground">
                    Mensagem
                  </th>
                  <th className="p-2 text-right text-xs font-medium text-muted-foreground">
                    Ocorrências
                  </th>
                  <th className="p-2 text-left text-xs font-medium text-muted-foreground">
                    Primeira vez
                  </th>
                  <th className="p-2 text-left text-xs font-medium text-muted-foreground">
                    Última vez
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr
                    key={`${row.source}-${row.message}`}
                    className="border-b border-border/30 transition-colors hover:bg-muted/20"
                  >
                    <td className="p-2">
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABEL[row.source]}
                      </Badge>
                    </td>
                    <td className="max-w-[600px] break-words p-2 font-mono text-xs">
                      {row.message}
                    </td>
                    <td className="p-2 text-right font-bold tabular-nums text-destructive">
                      {row.occurrences}
                    </td>
                    <td className="whitespace-nowrap p-2 font-mono text-xs text-muted-foreground">
                      {formatTime(row.first_seen)}
                    </td>
                    <td className="whitespace-nowrap p-2 font-mono text-xs text-muted-foreground">
                      {formatTime(row.last_seen)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
