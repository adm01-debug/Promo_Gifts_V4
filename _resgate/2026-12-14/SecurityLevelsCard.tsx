import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldCheck } from 'lucide-react';
import {
  MIN_DETECTIONS,
  REPEAT_FAILURE_THRESHOLD,
  useSecurityLevels,
  type SecurityLevelsResult,
} from '@/hooks/infrastructure/useSecurityLevels';

function StatusBadge({ status }: { status: SecurityLevelsResult['status'] }) {
  if (status === 'bom') {
    return (
      <Badge variant="secondary" className="gap-1">
        <CheckCircle2 className="h-3 w-3" /> mitigado
      </Badge>
    );
  }
  if (status === 'atencao') {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="h-3 w-3" /> detecção sem mitigação
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <HelpCircle className="h-3 w-3" /> sem amostra suficiente
    </Badge>
  );
}

export function SecurityLevelsCard() {
  const { data, isPending, isError, error, refetch } = useSecurityLevels();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4" />
          Segurança medida (SLO 4)
        </CardTitle>
        <CardDescription>
          Detecções automáticas de bot e falhas de login dos últimos {data?.windowDays ?? 30} dias.
          Mede cobertura de mitigação — não existe registro do intervalo detecção→bloqueio, então
          tempo de resposta não é afirmado aqui.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-3/4" />
          </div>
        ) : isError ? (
          <div role="alert" className="space-y-2 text-sm">
            <p className="text-destructive">
              Não foi possível medir agora: {error instanceof Error ? error.message : 'falha desconhecida'}
            </p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">
                {data.detections} detecção{data.detections === 1 ? '' : 'ões'} de bot ·{' '}
                {data.mitigated} bloqueada{data.mitigated === 1 ? '' : 's'}
              </span>
              <StatusBadge status={data.status} />
            </div>

            <ul className="divide-y text-sm">
              <li className="flex items-center justify-between gap-2 py-2">
                <span className="text-muted-foreground">IPs que geraram detecção</span>
                <span className="font-medium">{data.detectedIps}</span>
              </li>
              <li className="flex items-center justify-between gap-2 py-2">
                <span className="text-muted-foreground">Detecções sem bloqueio</span>
                <span className="font-medium">{data.unmitigated}</span>
              </li>
              <li className="flex items-center justify-between gap-2 py-2">
                <span className="text-muted-foreground">
                  IPs reincidentes em falha (&ge; {REPEAT_FAILURE_THRESHOLD})
                </span>
                <span className="font-medium">
                  {data.reincidentIps}
                  {data.reincidentWithoutBlock > 0 && ` · ${data.reincidentWithoutBlock} sem bloqueio`}
                </span>
              </li>
              <li className="flex items-center justify-between gap-2 py-2">
                <span className="text-muted-foreground">Tentativas de login / falhas</span>
                <span className="font-medium">
                  {data.loginAttempts} / {data.loginFailures}
                  {data.failureRate === null ? '' : ` (${(data.failureRate * 100).toFixed(1)}%)`}
                </span>
              </li>
            </ul>

            {data.status === 'atencao' && (
              <p className="text-xs text-destructive">
                Existe detecção registrada que não virou bloqueio. Isso é incidente aberto, não
                “tudo normal”: a meta de 4 h só fecha quando a mitigação acontece.
              </p>
            )}
            {data.status === 'sem_dados' && (
              <p className="text-xs text-muted-foreground">
                Menos de {MIN_DETECTIONS} detecções e nenhum IP reincidente no período. Não é prova
                de ausência de ataque — é ausência de registro.
              </p>
            )}
            {data.sources.some((s) => s.error) && (
              <p className="text-xs text-destructive">
                Fonte cega:{' '}
                {data.sources
                  .filter((s) => s.error)
                  .map((s) => `${s.table} (${s.error})`)
                  .join(' · ')}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}