/**
 * /admin/novidades-pipeline — gestão da esteira de novidades.
 *
 * `public.product_novelties` tem 2.338 registros e nenhuma tela. A vitrine
 * /novidades lê `products.is_new`, não a esteira, e nada no projeto ligava
 * `is_highlighted` — por isso a faixa de destaques da home é vazia há meses.
 * Leitura e escrita pelas RPCs de
 * `supabase/migrations/20261206190000_fn_novidades_pipeline.sql`.
 */
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Sparkles,
  Star,
} from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  NOVELTIES_PAGE_SIZE,
  type NoveltyStatusFilter,
  formatBRL,
  staleSources,
  useNoveltiesBySource,
  useNoveltiesPipeline,
  useNoveltiesStats,
  useNoveltyHealth,
  useNoveltySetFlags,
} from '@/hooks/admin/useNoveltiesPipeline';

const STATUS_LABELS: Array<{ value: NoveltyStatusFilter; label: string }> = [
  { value: 'vigentes', label: 'Vigentes' },
  { value: 'destaques', label: 'Destaques' },
  { value: 'expirando', label: 'Vencem em 7 dias' },
  { value: 'inativas', label: 'Histórico (inativas)' },
  { value: 'todas', label: 'Todas' },
];

function formatDate(iso: string | null): string {
  if (!iso) return '--';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '--' : d.toLocaleDateString('pt-BR');
}

export default function AdminNovidadesPipelinePage() {
  const [status, setStatus] = useState<NoveltyStatusFilter>('vigentes');
  const [source, setSource] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const stats = useNoveltiesStats();
  const fontes = useNoveltiesBySource();
  const saude = useNoveltyHealth();
  const lista = useNoveltiesPipeline({ status, source, search: buscaAplicada, page });
  const setFlags = useNoveltySetFlags();

  const linhas = useMemo(() => lista.data ?? [], [lista.data]);
  const total = linhas[0]?.totalCount ?? 0;
  const paradas = useMemo(() => staleSources(fontes.data), [fontes.data]);
  const ultimaPagina = Math.max(0, Math.ceil(total / NOVELTIES_PAGE_SIZE) - 1);

  function trocarStatus(novo: NoveltyStatusFilter) {
    setStatus(novo);
    setPage(0);
  }

  function trocarFonte(nova: string | null) {
    setSource((atual) => (atual === nova ? null : nova));
    setPage(0);
  }

  function aplicarBusca() {
    setBuscaAplicada(busca.trim() === '' ? null : busca.trim());
    setPage(0);
  }

  return (
    <>
      <PageSEO
        title="Esteira de novidades"
        description="Gestão e curadoria das novidades detectadas nos fornecedores."
        path="/admin/novidades-pipeline"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <Sparkles className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-novidades-pipeline"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Esteira de novidades
            </h1>
            <p className="text-muted-foreground">
              O que os fornecedores lançaram, o que está no ar e o que você escolheu destacar
            </p>
          </div>
        </div>

        {lista.error && (
          <Card className="border-destructive/40">
            <CardContent className="py-4 text-sm" data-testid="erro-lista">
              Não foi possível carregar a esteira. Se a mensagem fala em acesso restrito, esta tela
              precisa de papel administrador.
            </CardContent>
          </Card>
        )}

        {/* KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stats.isLoading ? (
            <>
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </>
          ) : (
            <>
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">Novidades vigentes</p>
                  <p data-testid="kpi-vigentes" className="text-3xl font-bold">
                    {stats.data?.vigentes ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    de {stats.data?.total ?? 0} já detectadas
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">Destaques no ar</p>
                  <p data-testid="kpi-destaques" className="text-3xl font-bold">
                    {stats.data?.destaquesVigentes ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(stats.data?.destaquesVigentes ?? 0) === 0
                      ? 'a faixa de destaques da home está vazia'
                      : `${stats.data?.destaquesQualquer ?? 0} marcados ao todo`}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">Vencem em 7 dias</p>
                  <p data-testid="kpi-expirando" className="text-3xl font-bold">
                    {stats.data?.expirando7d ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">saem da vitrine sozinhas</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">Vigentes com problema</p>
                  <p data-testid="kpi-problema" className="text-3xl font-bold">
                    {(stats.data?.semImagem ?? 0) + (stats.data?.semPreco ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {stats.data?.semImagem ?? 0} sem foto · {stats.data?.semPreco ?? 0} sem preço
                  </p>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        {(stats.data?.destaquesVigentes ?? 0) === 0 && !stats.isLoading && (
          <Card className="border-amber-500/40 bg-amber-500/5">
            <CardContent
              className="flex items-start gap-2 py-4 text-sm"
              data-testid="aviso-sem-destaque"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Nenhuma novidade está marcada como destaque, então a faixa de destaques da home não
                mostra nada. Marque com a estrela as que devem aparecer.
              </span>
            </CardContent>
          </Card>
        )}

        {/* Fontes paradas */}
        {paradas.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Fornecedores que pararam de entregar novidade
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {paradas.map((f) => (
                <div
                  key={f.source}
                  data-testid="fonte-parada"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div>
                    <span className="font-semibold">{f.source}</span>
                    <span className="ml-2 text-muted-foreground">
                      {f.vigentes} vigentes de {f.total}
                    </span>
                  </div>
                  <Badge variant="outline">
                    {f.diasSemNovidade} dias sem novidade · última em {formatDate(f.ultimaDeteccao)}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Filtros */}
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2 py-4">
            {STATUS_LABELS.map((s) => (
              <Button
                key={s.value}
                data-testid={`filtro-${s.value}`}
                size="sm"
                variant={status === s.value ? 'default' : 'outline'}
                onClick={() => trocarStatus(s.value)}
              >
                {s.label}
              </Button>
            ))}
            <div className="ml-auto flex items-center gap-2">
              <Input
                data-testid="busca-novidade"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') aplicarBusca();
                }}
                placeholder="Produto, SKU ou código do fornecedor"
                className="w-64"
              />
              <Button size="sm" variant="secondary" onClick={aplicarBusca}>
                Buscar
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Fontes como filtro */}
        {(fontes.data ?? []).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {(fontes.data ?? []).map((f) => (
              <Button
                key={f.source}
                data-testid="chip-fonte"
                size="sm"
                variant={source === f.source ? 'default' : 'outline'}
                onClick={() => trocarFonte(f.source)}
              >
                {f.source} ({f.vigentes})
              </Button>
            ))}
          </div>
        )}

        {/* Lista */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {total} {total === 1 ? 'novidade' : 'novidades'} neste filtro
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {lista.isLoading && (
              <>
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </>
            )}

            {!lista.isLoading && linhas.length === 0 && (
              <p
                data-testid="lista-vazia"
                className="py-6 text-center text-sm text-muted-foreground"
              >
                Nenhuma novidade com esse filtro.
              </p>
            )}

            {linhas.map((n) => (
              <div
                key={n.noveltyId}
                data-testid="novelty-row"
                className="flex flex-wrap items-center gap-3 rounded-lg border p-3"
              >
                {n.primaryImageUrl ? (
                  <img
                    src={n.primaryImageUrl}
                    alt={n.productName}
                    loading="lazy"
                    className="h-14 w-14 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded bg-muted text-xs text-muted-foreground">
                    sem foto
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {n.productId ? (
                      <a
                        href={`/produto/${n.productId}`}
                        className="truncate font-semibold hover:underline"
                      >
                        {n.productName}
                      </a>
                    ) : (
                      <span className="truncate font-semibold">{n.productName}</span>
                    )}
                    {n.isHighlighted && <Badge variant="secondary">destaque</Badge>}
                    {!n.isActive && <Badge variant="outline">inativa</Badge>}
                    {n.isActive && n.daysRemaining !== null && n.daysRemaining <= 7 && (
                      <Badge variant="destructive">vence em {n.daysRemaining} dias</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {n.productSku} · {n.source}
                    {n.supplierCode ? ` · ${n.supplierCode}` : ''} · detectada em{' '}
                    {formatDate(n.detectedAt)}
                    {n.expiresAt ? ` · expira em ${formatDate(n.expiresAt)}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {n.salePrice > 0 ? formatBRL(n.salePrice) : 'sem preço'} · {n.stockQuantity} em
                    estoque
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    data-testid="btn-destaque"
                    size="sm"
                    variant={n.isHighlighted ? 'default' : 'outline'}
                    disabled={setFlags.isPending}
                    onClick={() =>
                      setFlags.mutate({
                        noveltyId: n.noveltyId,
                        isHighlighted: !n.isHighlighted,
                      })
                    }
                  >
                    <Star className="mr-1 h-4 w-4" />
                    {n.isHighlighted ? 'Destacada' : 'Destacar'}
                  </Button>
                  <Button
                    data-testid="btn-vigencia"
                    size="sm"
                    variant="outline"
                    disabled={setFlags.isPending}
                    onClick={() =>
                      setFlags.mutate({ noveltyId: n.noveltyId, isActive: !n.isActive })
                    }
                  >
                    {n.isActive ? (
                      <>
                        <EyeOff className="mr-1 h-4 w-4" />
                        Tirar do ar
                      </>
                    ) : (
                      <>
                        <Eye className="mr-1 h-4 w-4" />
                        Colocar no ar
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))}

            {total > NOVELTIES_PAGE_SIZE && (
              <div className="flex items-center justify-between pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </Button>
                <span data-testid="paginacao" className="text-sm text-muted-foreground">
                  Página {page + 1} de {ultimaPagina + 1}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= ultimaPagina}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Saúde da esteira */}
        {saude.data && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Vitrine x esteira</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm" data-testid="bloco-saude">
              <p>
                A vitrine mostra <strong>{saude.data.frontendBadgeCount}</strong> produtos como
                novidade; a esteira tem <strong>{saude.data.dbPipelineCount}</strong> vigentes
                {saude.data.diff !== 0 ? ` (diferença de ${saude.data.diff})` : ' (sem diferença)'}.
              </p>
              <p className="text-muted-foreground">
                Entre as vigentes: {saude.data.stockout} sem estoque, {saude.data.priceZero} sem
                preço, {saude.data.noImage} sem foto.
              </p>
              {saude.data.checkedAt && (
                <p className="text-xs text-muted-foreground">
                  Medido em {formatDate(saude.data.checkedAt)}
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
