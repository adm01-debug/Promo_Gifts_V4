import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import {
  useEngravingHealthCheck,
  type EngravingHealthStatus,
} from '@/hooks/gravacao/useEngravingHealthCheck';

const STATUS_UI: Record<
  EngravingHealthStatus,
  { label: string; variant: 'default' | 'destructive' | 'secondary' }
> = {
  SAUDAVEL: { label: 'Saudável', variant: 'default' },
  DEGRADADO: { label: 'Degradado', variant: 'secondary' },
  CRITICO: { label: 'Crítico', variant: 'destructive' },
};

/** Cabeçalho "Saúde da gravação" (admin): status geral, alertas e teste das RPCs. */
export function EngravingHealthHeader() {
  const { isSupervisorOrAbove } = useAuth();
  const { data, isLoading, isError, error, refetch, isFetching, permissionDenied } =
    useEngravingHealthCheck(isSupervisorOrAbove);

  if (!isSupervisorOrAbove || permissionDenied) return null;

  if (isLoading) {
    return <Skeleton className="h-24 w-full" data-testid="engraving-health-loading" />;
  }

  if (isError || !data) {
    return (
      <Card data-testid="engraving-health-error">
        <CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
          <span className="flex items-center gap-2 text-destructive">
            <XCircle className="h-4 w-4" />
            Não foi possível consultar a saúde da gravação
            {error instanceof Error ? `: ${error.message}` : '.'}
          </span>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    );
  }

  const ui = STATUS_UI[data.status_geral];
  const rpcs = Object.entries(data.funcoes_rpc);

  return (
    <Card data-testid="engraving-health-header">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Saúde da gravação</h2>
            <Badge variant={ui.variant} data-testid="engraving-health-status">
              {ui.label}
            </Badge>
            {data.cobertura && (
              <span
                className="text-xs text-muted-foreground"
                data-testid="engraving-health-coverage"
              >
                {data.cobertura.com_tecnica} de {data.cobertura.produtos_ativos} produtos ativos com
                técnica ({data.cobertura.pct_cobertura}%)
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Atualizar saúde da gravação"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {data.alertas.length === 0 ? (
          <p
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="engraving-health-no-alerts"
          >
            <CheckCircle2 className="h-4 w-4" /> Sem alertas.
          </p>
        ) : (
          <ul className="space-y-2" data-testid="engraving-health-alerts">
            {data.alertas.map((a) => (
              <li key={`${a.paradoxo}-${a.descricao}`} className="rounded-md border p-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
                  <Badge variant="outline">{a.paradoxo}</Badge>
                  <span className="text-xs text-muted-foreground">{a.severidade}</span>
                  {a.count !== null && <span className="text-xs tabular-nums">{a.count}</span>}
                </div>
                <p className="mt-1">{a.descricao}</p>
                {a.acao && <p className="text-xs text-muted-foreground">Ação: {a.acao}</p>}
              </li>
            ))}
          </ul>
        )}

        {rpcs.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs" data-testid="engraving-health-rpcs">
            {rpcs.map(([name, ok]) => (
              <span key={name} className="flex items-center gap-1">
                {ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-label="ok" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-destructive" aria-label="falhou" />
                )}
                {name}
              </span>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
