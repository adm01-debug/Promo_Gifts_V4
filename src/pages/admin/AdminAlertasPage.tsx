/**
 * /admin/alertas — lista acionável dos alertas que o banco já detecta.
 *
 * A view `public.v_system_alerts` aponta 11 tipos de problema (produtos sem NCM,
 * variantes sem fornecedor preferido, fornecedor sem sincronizar, drift de
 * schema, fila de IA travada, produtos sem foto, estoque crítico, cron falhando,
 * importação parada). Nada disso aparecia em tela nenhuma.
 */
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BellRing, ChevronRight, Info, RefreshCw, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  countBySeverity,
  SYSTEM_ALERTS_QUERY_KEY,
  useSystemAlerts,
  type AlertSeverity,
  type SystemAlert,
} from '@/hooks/admin/useSystemAlerts';

const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  critical: 'Crítico',
  warning: 'Atenção',
  info: 'Informativo',
};

function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  if (severity === 'critical') {
    return (
      <Badge
        className="gap-1 border-destructive/30 bg-destructive/10 text-destructive"
        variant="outline"
      >
        <XCircle className="h-3 w-3" /> {SEVERITY_LABEL.critical}
      </Badge>
    );
  }
  if (severity === 'warning') {
    return (
      <Badge className="gap-1 border-warning/30 bg-warning/10 text-warning" variant="outline">
        <AlertTriangle className="h-3 w-3" /> {SEVERITY_LABEL.warning}
      </Badge>
    );
  }
  return (
    <Badge className="gap-1" variant="outline">
      <Info className="h-3 w-3" /> {SEVERITY_LABEL.info}
    </Badge>
  );
}

function formatApuradoEm(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function AlertRow({ alert }: { alert: SystemAlert }) {
  return (
    <Card data-testid="alerta-card">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={alert.severidade} />
            <span className="font-mono text-xs text-muted-foreground">{alert.codigo}</span>
          </div>
          <p className="font-medium text-foreground">{alert.mensagem}</p>
          {alert.detalhe ? (
            <p className="break-words text-sm text-muted-foreground">{alert.detalhe}</p>
          ) : null}
        </div>
        {alert.acaoHref ? (
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link to={alert.acaoHref}>
              Resolver <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : (
          <span className="shrink-0 text-xs text-muted-foreground">Sem tela para resolver</span>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminAlertasPage() {
  const { data, isLoading, error, isFetching } = useSystemAlerts();
  const qc = useQueryClient();

  const alerts = data ?? [];
  const counts = countBySeverity(alerts);
  const apuradoEm = alerts[0]?.apuradoEm ?? null;

  return (
    <>
      <PageSEO
        title="Alertas do Sistema"
        description="Problemas que o banco já detectou e precisam de ação."
        path="/admin/alertas"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1400px] animate-fade-in space-y-4 px-3 py-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1
              data-testid="page-title-alertas"
              className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
              <BellRing className="h-7 w-7 text-primary" />
              Alertas do Sistema
            </h1>
            <p className="text-sm text-muted-foreground">
              Problemas de catálogo, fornecedor e importação que o banco detecta sozinho.
              {apuradoEm ? ` Apurado em ${formatApuradoEm(apuradoEm)}.` : ''}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={isFetching}
            onClick={() => qc.invalidateQueries({ queryKey: SYSTEM_ALERTS_QUERY_KEY })}
          >
            <RefreshCw className={`mr-1 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Críticos</CardDescription>
              <CardTitle data-testid="kpi-critical" className="text-3xl text-destructive">
                {counts.critical}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Atenção</CardDescription>
              <CardTitle data-testid="kpi-warning" className="text-3xl text-warning">
                {counts.warning}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Informativos</CardDescription>
              <CardTitle data-testid="kpi-info" className="text-3xl">
                {counts.info}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <Card>
            <CardContent className="space-y-1 p-6 text-sm">
              <p className="text-destructive">Não foi possível carregar os alertas.</p>
              <p className="text-muted-foreground">
                A leitura exige perfil de supervisor ou acima. Se o erro persistir, a migration{' '}
                <code>20261206150000_fn_system_alerts_list</code> ainda não foi aplicada em
                produção.
              </p>
            </CardContent>
          </Card>
        ) : alerts.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              Nenhum alerta ativo. Catálogo, fornecedores e filas estão dentro do esperado.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <AlertRow key={`${a.codigo}-${a.mensagem}`} alert={a} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
