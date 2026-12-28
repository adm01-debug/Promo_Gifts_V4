/**
 * /admin/plano-compra-ruptura — quanto dinheiro falta em cada fornecedor.
 *
 * A soma por fornecedor × nível existe em `public.vw_rupture_gap_purchase` e não
 * aparecia em tela nenhuma. A tela /estoque mostra item a item; aqui é o total.
 * Leitura pelas RPCs de `supabase/migrations/20261216094516_fn_rupture_plano_compra.sql`.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, ShoppingCart } from 'lucide-react';
import { IntelligenceActionLists } from '@/components/admin/stock/IntelligenceActionLists';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  RUPTURE_ITEMS_PAGE_SIZE,
  formatBRL,
  supplierRanking,
  totalsByLevel,
  useLowConfidenceSuppliers,
  usePurchasePlan,
  useRuptureConfidenceAudit,
  useRuptureItemsByLevel,
} from '@/hooks/stock/useRupturePurchasePlan';

function nivelTone(nivel: string): string {
  if (nivel === 'CRÍTICO') return 'bg-red-500/10 text-red-700 dark:text-red-400';
  if (nivel === 'ALERTA') return 'bg-orange-500/10 text-orange-700 dark:text-orange-400';
  if (nivel === 'ATENÇÃO') return 'bg-amber-500/10 text-amber-700 dark:text-amber-400';
  if (nivel === 'RUPTURA') return 'bg-slate-500/10 text-slate-700 dark:text-slate-300';
  return 'bg-muted text-muted-foreground';
}

export default function RupturePurchasePlanPage() {
  const [nivelAberto, setNivelAberto] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const plano = usePurchasePlan();
  const confianca = useRuptureConfidenceAudit();
  const itens = useRuptureItemsByLevel(nivelAberto, page);
  const piores = useLowConfidenceSuppliers(confianca.data);

  const linhas = useMemo(() => plano.data ?? [], [plano.data]);
  const niveis = useMemo(() => totalsByLevel(linhas), [linhas]);
  const ranking = useMemo(() => supplierRanking(linhas), [linhas]);

  function abrirNivel(nivel: string) {
    setNivelAberto((atual) => (atual === nivel ? null : nivel));
    setPage(0);
  }

  return (
    <>
      <PageSEO
        title="Plano de compra da ruptura"
        description="Quanto investir em cada fornecedor para fechar o buraco de estoque."
        path="/admin/plano-compra-ruptura"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <ShoppingCart className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-plano-compra"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Plano de compra da ruptura
            </h1>
            <p className="text-muted-foreground">
              Quanto investir em cada fornecedor para fechar o buraco de estoque
            </p>
          </div>
        </div>

        {plano.error && (
          <Card className="border-destructive/40">
            <CardContent className="py-4 text-sm">
              <p className="font-medium text-destructive">
                Não foi possível ler o plano de compra.
              </p>
              <p className="mt-1 text-muted-foreground">
                {plano.error instanceof Error ? plano.error.message : 'Erro desconhecido.'} As
                funções de leitura entram em produção com a migration{' '}
                <code>20261216094516_fn_rupture_plano_compra</code>.
              </p>
            </CardContent>
          </Card>
        )}

        {plano.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {niveis.map((n) => (
              <Card
                key={n.nivel}
                data-testid="nivel-card"
                className={nivelAberto === n.nivel ? 'border-primary' : ''}
              >
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-sm font-medium">
                    <span className={`rounded px-2 py-0.5 ${nivelTone(n.nivel)}`}>{n.nivel}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {n.totalSkus} SKU(s)
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <p data-testid={`valor-${n.nivel}`} className="text-2xl font-bold">
                    {formatBRL(n.valorCompra)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {n.totalGapUnidades.toLocaleString('pt-BR')} unidade(s) · {n.fornecedores}{' '}
                    fornecedor(es)
                  </p>
                  {!n.temSinalDeDemanda && (
                    <p
                      data-testid="aviso-sem-sinal"
                      className="flex items-start gap-1 pt-1 text-xs text-amber-600 dark:text-amber-400"
                    >
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                      Sem sinal de demanda: a falta é 1 unidade por SKU, não uma previsão de venda.
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2 w-full"
                    onClick={() => abrirNivel(n.nivel)}
                  >
                    {nivelAberto === n.nivel ? 'Fechar itens' : 'Ver itens'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!plano.isLoading && niveis.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Os valores não se somam entre níveis: RUPTURA não tem sinal de demanda e entraria no
            total como ruído.
          </p>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Por fornecedor</CardTitle>
          </CardHeader>
          <CardContent>
            {plano.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : ranking.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum fornecedor com falta de estoque no último cálculo.
              </p>
            ) : (
              <div className="space-y-2">
                {ranking.map((r) => (
                  <div
                    key={`${r.supplierId ?? r.supplierName}-${r.nivel}`}
                    data-testid="fornecedor-linha"
                    className="flex flex-col gap-1 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`rounded px-2 py-0.5 text-xs ${nivelTone(r.nivel)}`}>
                          {r.nivel}
                        </span>
                        <span className="truncate font-medium">{r.supplierName}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {r.totalSkus} SKU(s) · {r.totalGapUnidades.toLocaleString('pt-BR')}{' '}
                        unidade(s) · pior cobertura {r.piorCobertura.toFixed(1)} dia(s)
                        {r.skusComAnomalia > 0
                          ? ` · ${r.skusComAnomalia} com pico suspeito de venda`
                          : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-lg font-semibold">
                      {formatBRL(r.valorCompra)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {nivelAberto !== null && (
          <Card data-testid="itens-do-nivel">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Itens em {nivelAberto}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {itens.error ? (
                <p className="py-6 text-center text-sm text-destructive">
                  Não foi possível carregar os itens deste nível.
                </p>
              ) : itens.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : (itens.data ?? []).length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum item neste nível.
                </p>
              ) : (
                <>
                  {(itens.data ?? []).map((i) => (
                    <div
                      key={i.vssId}
                      data-testid="item-ruptura"
                      className="flex flex-col gap-1 rounded-lg border p-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {i.supplierSku ?? 'sem SKU'}{' '}
                          <span className="font-normal text-muted-foreground">
                            · {i.supplierName}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          estoque {i.stockTotal.toLocaleString('pt-BR')} · falta{' '}
                          {i.gapUnidades.toLocaleString('pt-BR')} · cobre{' '}
                          {i.coberturaDias.toFixed(1)} dia(s) · prazo do fornecedor {i.leadTimeDias}{' '}
                          dia(s)
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {i.anomaliaSpike && (
                          <Badge variant="outline" className="text-[11px]">
                            pico suspeito
                          </Badge>
                        )}
                        <Badge variant="secondary" className="text-[11px]">
                          sinal {i.confidenceLevel}
                        </Badge>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-1 text-sm text-muted-foreground">
                    <span>Página {page + 1}</span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={page === 0}
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                        className="gap-1"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Anterior
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={(itens.data ?? []).length < RUPTURE_ITEMS_PAGE_SIZE}
                        onClick={() => setPage((p) => p + 1)}
                        className="gap-1"
                      >
                        Próxima
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Onde o número é menos confiável</CardTitle>
          </CardHeader>
          <CardContent>
            {confianca.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : piores.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Sem dado de qualidade de sinal para mostrar.
              </p>
            ) : (
              <div className="space-y-2">
                {piores.map((c) => (
                  <div
                    key={`${c.supplierName}-${c.nivel}-${c.confidenceLevel}`}
                    data-testid="confianca-linha"
                    className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.supplierName}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.nivel} · {c.totalVss} item(ns) · {c.insuficiente} sem histórico
                        suficiente
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold">
                      {c.pctAltaMedia.toFixed(0)}% confiável
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <IntelligenceActionLists />
      </div>
    </>
  );
}
