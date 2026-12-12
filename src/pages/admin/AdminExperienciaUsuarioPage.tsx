import { useState } from 'react';
import { Activity } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  TELEMETRY_WINDOWS,
  useTelemetryOverview,
  type TelemetryWindow,
} from '@/hooks/admin/useTelemetryOverview';

const WINDOW_LABELS: Record<TelemetryWindow, string> = {
  1: '24 horas',
  7: '7 dias',
  30: '30 dias',
};

const TYPE_LABELS: Record<string, string> = {
  error: 'Erros',
  interaction: 'Ações no orçamento',
  performance: 'Tempo de carregamento',
  ux_action: 'Cliques e navegação',
};

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function segundos(ms: number | null): string {
  if (ms === null) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function quando(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export default function AdminExperienciaUsuarioPage() {
  const [days, setDays] = useState<TelemetryWindow>(7);
  const query = useTelemetryOverview(days);
  const dados = query.data;

  const erros = dados?.por_tipo.find((t) => t.event_type === 'error');
  const maisLenta = dados?.lentas_top[0];
  const handoffs = dados?.handoffs.reduce((acc, h) => acc + h.total, 0) ?? 0;

  return (
    <div className="container mx-auto max-w-7xl space-y-6 px-4 py-6">
      <PageSEO title="Experiência do usuário" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-experiencia"
        >
          <Activity className="h-6 w-6" aria-hidden />
          Experiência do usuário
        </h1>
        <p className="text-sm text-muted-foreground">
          O que quem usa o site está enfrentando: erros, páginas lentas e quantos orçamentos
          começaram a partir do carrinho ou de um link. Medido no próprio site, não estimado.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" data-testid="janela-filtros">
        {TELEMETRY_WINDOWS.map((w) => (
          <Button
            key={w}
            size="sm"
            variant={w === days ? 'default' : 'outline'}
            onClick={() => setDays(w)}
          >
            {WINDOW_LABELS[w]}
          </Button>
        ))}
      </div>

      {query.isLoading && (
        <div className="space-y-3" data-testid="experiencia-loading">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {query.isError && (
        <Card data-testid="experiencia-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar os dados de uso.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query.error instanceof Error ? query.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-4" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {dados && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="experiencia-kpis">
            <Kpi
              label="Eventos registrados"
              value={dados.total_eventos.toLocaleString('pt-BR')}
              hint={`em ${WINDOW_LABELS[days]}`}
            />
            <Kpi
              label="Erros"
              value={(erros?.total ?? 0).toLocaleString('pt-BR')}
              hint={erros ? `${erros.sessoes} sessões afetadas` : 'nenhum registrado'}
            />
            <Kpi
              label="Página mais lenta"
              value={segundos(maisLenta?.p95_ms ?? null)}
              hint={maisLenta?.name ?? 'sem amostras'}
            />
            <Kpi
              label="Orçamentos iniciados"
              value={String(handoffs)}
              hint="a partir de carrinho ou link"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Volume por tipo de evento</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-tipos">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Eventos</TableHead>
                    <TableHead className="text-right">Sessões</TableHead>
                    <TableHead>Último</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.por_tipo.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-sm text-muted-foreground">
                        Nenhum evento nesta janela.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.por_tipo.map((t) => (
                      <TableRow key={t.event_type} data-testid="linha-tipo">
                        <TableCell>{TYPE_LABELS[t.event_type] ?? t.event_type}</TableCell>
                        <TableCell className="text-right">
                          {t.total.toLocaleString('pt-BR')}
                        </TableCell>
                        <TableCell className="text-right">{t.sessoes}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {quando(t.last_seen)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Páginas mais lentas</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-lentas">
                <TableHeader>
                  <TableRow>
                    <TableHead>Página</TableHead>
                    <TableHead className="text-right">Pior caso (p95)</TableHead>
                    <TableHead className="text-right">Média</TableHead>
                    <TableHead className="text-right">Amostras</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.lentas_top.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-sm text-muted-foreground">
                        Sem medições de carregamento nesta janela.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.lentas_top.map((l) => (
                      <TableRow key={l.name} data-testid="linha-lenta">
                        <TableCell className="max-w-md truncate">{l.name}</TableCell>
                        <TableCell className="text-right">
                          {(l.p95_ms ?? 0) > 5000 ? (
                            <Badge variant="destructive">{segundos(l.p95_ms)}</Badge>
                          ) : (
                            segundos(l.p95_ms)
                          )}
                        </TableCell>
                        <TableCell className="text-right">{segundos(l.media_ms)}</TableCell>
                        <TableCell className="text-right">{l.amostras}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Erros mais frequentes</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-erros">
                <TableHeader>
                  <TableRow>
                    <TableHead>Erro</TableHead>
                    <TableHead className="text-right">Ocorrências</TableHead>
                    <TableHead className="text-right">Sessões</TableHead>
                    <TableHead>Último</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.erros_top.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-sm text-muted-foreground">
                        Nenhum erro registrado nesta janela.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.erros_top.map((e) => (
                      <TableRow key={e.name} data-testid="linha-erro">
                        <TableCell className="max-w-md truncate">{e.name}</TableCell>
                        <TableCell className="text-right">{e.total}</TableCell>
                        <TableCell className="text-right">{e.sessoes}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {quando(e.last_seen)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">De onde vêm os orçamentos</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-handoffs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Origem</TableHead>
                    <TableHead className="text-right">Orçamentos</TableHead>
                    <TableHead>Último</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.handoffs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-sm text-muted-foreground">
                        Nenhum orçamento iniciado por carrinho ou link nesta janela.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.handoffs.map((h) => (
                      <TableRow key={h.fonte} data-testid="linha-handoff">
                        <TableCell>{h.fonte}</TableCell>
                        <TableCell className="text-right">{h.total}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {quando(h.last_seen)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Apurado em {quando(dados.generated_at)} · janela de {dados.window_days} dia(s).
          </p>
        </>
      )}
    </div>
  );
}
