/**
 * AiRoutingDecisionsPanel — auditoria do roteador de IA (`ai_routing_decisions`):
 * % por resultado, duração média, taxa de fallback por função e tentativas por decisão.
 */
import { Fragment, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import {
  AI_ROUTING_LIMIT,
  useAiRoutingDecisions,
  type AiRoutingPeriod,
} from '@/hooks/intelligence/useAiRoutingDecisions';
import { summarizeRoutingDecisions } from '@/lib/ai/routing-decisions';

const OUTCOME_LABEL: Record<string, string> = {
  success: 'Sucesso',
  fallback_used: 'Fallback usado',
  all_failed: 'Todos falharam',
  quota_blocked: 'Cota bloqueada',
  no_routing: 'Sem roteamento',
};
const SUMMARY_OUTCOMES = ['fallback_used', 'all_failed', 'quota_blocked'] as const;

const pctFmt = (n: number) => `${n.toFixed(1)}%`;

export function AiRoutingDecisionsPanel({ period }: { period: AiRoutingPeriod }) {
  const { data, isLoading, error, refetch, isFetching } = useAiRoutingDecisions(period);
  const [open, setOpen] = useState<string | null>(null);

  const summary = useMemo(() => summarizeRoutingDecisions(data?.decisions ?? []), [data]);
  const names = data?.modelNames ?? {};
  const nameOf = (id: string | null) => (id ? (names[id] ?? `${id.slice(0, 8)}…`) : '—');

  return (
    <Card data-testid="ai-routing-decisions-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GitBranch className="h-4 w-4 text-primary" />
          Decisões do roteador de IA
        </CardTitle>
        <CardDescription>
          Modelos tentados, fallbacks e falhas por chamada (últimas {AI_ROUTING_LIMIT} no período).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-2" data-testid="ai-routing-loading">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar as decisões</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>{error instanceof Error ? error.message : 'Erro desconhecido.'}</span>
              <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : summary.total === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            Nenhuma decisão no período
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {SUMMARY_OUTCOMES.map((o) => (
                <div key={o} className="rounded-lg border border-border/50 bg-card/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {OUTCOME_LABEL[o]}
                  </p>
                  <p className="mt-1 text-2xl font-bold" data-testid={`routing-pct-${o}`}>
                    {pctFmt(summary.pct[o] ?? 0)}
                  </p>
                </div>
              ))}
              <div className="rounded-lg border border-border/50 bg-card/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Duração média
                </p>
                <p className="mt-1 text-2xl font-bold">{Math.round(summary.avgDurationMs)} ms</p>
              </div>
            </div>

            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 text-xs text-muted-foreground">
                  <th className="px-2 py-1 text-left font-medium">Função</th>
                  <th className="px-2 py-1 text-right font-medium">Chamadas</th>
                  <th className="px-2 py-1 text-right font-medium">Fallback</th>
                  <th className="px-2 py-1 text-right font-medium">Todos falharam</th>
                </tr>
              </thead>
              <tbody>
                {summary.byFunction.map((f) => (
                  <tr key={f.functionName} className="border-b border-border/20">
                    <td className="px-2 py-1 font-mono text-xs">{f.functionName}</td>
                    <td className="px-2 py-1 text-right">{f.total}</td>
                    <td className="px-2 py-1 text-right">{pctFmt(f.fallbackRate)}</td>
                    <td className="px-2 py-1 text-right">{f.allFailed}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 text-xs text-muted-foreground">
                  <th className="w-6" />
                  <th className="px-2 py-1 text-left font-medium">Quando</th>
                  <th className="px-2 py-1 text-left font-medium">Função</th>
                  <th className="px-2 py-1 text-left font-medium">Resultado</th>
                  <th className="px-2 py-1 text-left font-medium">Modelo final</th>
                  <th className="px-2 py-1 text-right font-medium">Duração</th>
                </tr>
              </thead>
              <tbody>
                {(data?.decisions ?? []).map((d) => {
                  const expanded = open === d.id;
                  return (
                    <Fragment key={d.id}>
                      <tr className="border-b border-border/20 hover:bg-accent/20">
                        <td className="px-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            aria-label={expanded ? 'Recolher tentativas' : 'Ver tentativas'}
                            aria-expanded={expanded}
                            onClick={() => setOpen(expanded ? null : d.id)}
                          >
                            {expanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                          </Button>
                        </td>
                        <td className="px-2 py-1 text-xs">
                          {new Date(d.createdAt).toLocaleString('pt-BR')}
                        </td>
                        <td className="px-2 py-1 font-mono text-xs">{d.functionName}</td>
                        <td className="px-2 py-1">
                          <Badge variant={d.outcome === 'success' ? 'secondary' : 'outline'}>
                            {OUTCOME_LABEL[d.outcome] ?? d.outcome}
                          </Badge>
                        </td>
                        <td className="px-2 py-1 text-xs">{nameOf(d.finalModelId)}</td>
                        <td className="px-2 py-1 text-right text-xs">{d.totalDurationMs} ms</td>
                      </tr>
                      {expanded && (
                        <tr className="border-b border-border/20 bg-muted/30">
                          <td />
                          <td colSpan={5} className="px-2 py-2">
                            {d.attempts.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Nenhuma tentativa registrada.
                              </p>
                            ) : (
                              <ol className="space-y-1 text-xs">
                                {d.attempts.map((a, i) => (
                                  <li key={`${d.id}-${i}`} className="flex flex-wrap gap-x-3">
                                    <span className="font-medium">
                                      {i + 1}. {nameOf(a.modelId)}
                                    </span>
                                    {a.providerSlug && <span>{a.providerSlug}</span>}
                                    <span>{a.status}</span>
                                    {a.errorKind && <span>erro: {a.errorKind}</span>}
                                    {a.latencyMs !== null && <span>{a.latencyMs} ms</span>}
                                  </li>
                                ))}
                              </ol>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
