/**
 * Padrões de navegação do app (/admin/telemetria).
 *
 * Fonte: RPC `fn_get_navigation_patterns` sobre `navigation_analytics` — telas de
 * origem mais comuns, botões mais clicados e saídas das páginas de produto e da
 * criação de orçamento. Hoje só os botões "Início" e "Teletransporte" gravam
 * evento (useNavigationAnalytics), então o volume é baixo e o card avisa isso em
 * vez de apresentar um painel quase vazio como se fosse conclusão.
 */
import { useState } from 'react';
import { Compass, RefreshCw, AlertTriangle, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  NAVIGATION_LOW_EVENTS_THRESHOLD,
  NAVIGATION_PATTERNS_PERIODS,
  useNavigationPatterns,
  type NavigationPatternsPeriod,
} from '@/hooks/admin/useNavigationPatterns';

export function NavigationPatternsCard() {
  const [days, setDays] = useState<NavigationPatternsPeriod>(30);
  const { data, isLoading, isError, refetch, isRefetching } = useNavigationPatterns(days);

  const isEmpty = !!data && data.totalEvents === 0;
  const isLow = !!data && data.totalEvents < NAVIGATION_LOW_EVENTS_THRESHOLD;

  return (
    <Card data-testid="navigation-patterns-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-primary" />
          <CardTitle className="text-base font-semibold">Padrões de navegação</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Período">
            {NAVIGATION_PATTERNS_PERIODS.map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                variant={p === days ? 'default' : 'outline'}
                className="h-7 px-2 text-xs"
                aria-pressed={p === days}
                onClick={() => setDays(p)}
              >
                {p}d
              </Button>
            ))}
          </div>
          {data && (
            <Badge variant="secondary" data-testid="navigation-patterns-total">
              {data.totalEvents.toLocaleString('pt-BR')} eventos
            </Badge>
          )}
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-md p-1 hover:bg-muted"
            aria-label="Atualizar"
          >
            <RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <div className="space-y-2" data-testid="navigation-patterns-loading">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {isError && (
          <div
            className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            data-testid="navigation-patterns-error"
          >
            <AlertTriangle className="h-4 w-4" />
            Não foi possível carregar os padrões de navegação.
          </div>
        )}

        {data && isLow && (
          <div
            className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning-foreground"
            data-testid="navigation-patterns-low"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {isEmpty
                ? `Nenhum evento de navegação nos últimos ${days} dias. `
                : `Poucos eventos nos últimos ${days} dias. `}
              Só 2 botões gravam navegação hoje (Início e Teletransporte); os números abaixo não
              representam o uso real do app até a instrumentação ser ampliada.
            </span>
          </div>
        )}

        {data && !isEmpty && (
          <>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-md border p-2" data-testid="navigation-exits-product">
                <p className="font-mono text-lg font-semibold">
                  {data.exitsFromProductPages.toLocaleString('pt-BR')}
                </p>
                <p className="text-[11px] text-muted-foreground">Saídas de páginas de produto</p>
              </div>
              <div className="rounded-md border p-2" data-testid="navigation-returned-home">
                <p className="font-mono text-lg font-semibold">
                  {data.returnedToHome.toLocaleString('pt-BR')}
                </p>
                <p className="text-[11px] text-muted-foreground">Voltaram para a home</p>
              </div>
              <div className="rounded-md border p-2" data-testid="navigation-exits-quote">
                <p className="font-mono text-lg font-semibold">
                  {data.exitsFromQuoteCreation.toLocaleString('pt-BR')}
                </p>
                <p className="text-[11px] text-muted-foreground">Saídas da criação de orçamento</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  Telas de origem mais comuns
                </div>
                {data.topSources.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sem telas de origem registradas.</p>
                ) : (
                  <table className="w-full text-sm" data-testid="navigation-top-sources">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-1">Caminho</th>
                        <th className="py-1 text-right">Acessos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topSources.map((s) => (
                        <tr key={s.path} className="border-b last:border-0">
                          <td className="py-1 font-mono text-xs">{s.path}</td>
                          <td className="py-1 text-right font-mono">{s.hits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  Botões mais clicados
                </div>
                {data.topButtons.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sem cliques registrados.</p>
                ) : (
                  <table className="w-full text-sm" data-testid="navigation-top-buttons">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-1">Botão</th>
                        <th className="py-1 text-right">Acessos</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topButtons.map((b) => (
                        <tr key={b.button} className="border-b last:border-0">
                          <td className="py-1">{b.button}</td>
                          <td className="py-1 text-right font-mono">{b.hits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
