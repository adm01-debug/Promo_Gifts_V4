/**
 * /admin/seo-catalogo — estado de SEO do catálogo.
 *
 * Lê as RPCs de `supabase/migrations/20261206163000_fix_seo_score_e_rpcs.sql`.
 * A mesma migration corrige `public.calculate_seo_score`, que lia uma tabela
 * inexistente e deixou a nota congelada desde 16/07/2026.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RefreshCw, Search, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  SEO_PAGE_SIZE,
  SEO_STATUS_LABEL,
  missingItems,
  useSeoCounters,
  useSeoDashboard,
  useSeoProducts,
  useSeoRecalc,
  type SeoProductRow,
  type SeoStatusCode,
} from '@/hooks/admin/useSeoCatalog';
import { sanitizeError } from '@/lib/security/sanitize-error';

const FILTROS: { code: SeoStatusCode | null; label: string }[] = [
  { code: null, label: 'Todos' },
  { code: 'ruim', label: SEO_STATUS_LABEL.ruim },
  { code: 'regular', label: SEO_STATUS_LABEL.regular },
  { code: 'bom', label: SEO_STATUS_LABEL.bom },
  { code: 'otimo', label: SEO_STATUS_LABEL.otimo },
];

function scoreTone(score: number): string {
  if (score >= 80) return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
  if (score >= 60) return 'bg-amber-500/10 text-amber-700 dark:text-amber-400';
  if (score >= 45) return 'bg-orange-500/10 text-orange-700 dark:text-orange-400';
  return 'bg-red-500/10 text-red-700 dark:text-red-400';
}

function ProductRow({
  product,
  onRecalc,
  recalculando,
}: {
  product: SeoProductRow;
  onRecalc: (id: string) => void;
  recalculando: boolean;
}) {
  const faltas = missingItems(product);
  return (
    <div
      data-testid="seo-product-row"
      className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={`rounded px-2 py-0.5 text-sm font-semibold ${scoreTone(product.seoScore)}`}
          >
            {product.seoScore}
          </span>
          <Link
            to={`/produto/${product.id}`}
            className="truncate font-medium hover:underline"
            title={product.name}
          >
            {product.name}
          </Link>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {product.sku ?? 'sem SKU'}
          {product.supplierName ? ` · ${product.supplierName}` : ''}
        </p>
        {faltas.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {faltas.map((f) => (
              <Badge key={f} variant="outline" className="text-[11px] font-normal">
                {f}
              </Badge>
            ))}
          </div>
        )}
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={recalculando}
        onClick={() => onRecalc(product.id)}
        className="shrink-0 gap-1.5"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${recalculando ? 'animate-spin' : ''}`} />
        Recalcular
      </Button>
    </div>
  );
}

export default function AdminSeoCatalogoPage() {
  const [status, setStatus] = useState<SeoStatusCode | null>('ruim');
  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [page, setPage] = useState(0);

  const dashboard = useSeoDashboard();
  const produtos = useSeoProducts({ status, search: buscaAplicada, page });
  const recalc = useSeoRecalc();

  const rows = useMemo(() => produtos.data ?? [], [produtos.data]);
  const counters = useSeoCounters(produtos.data);
  const resumo = dashboard.data?.[0];
  const totalPaginas = Math.max(1, Math.ceil(counters.total / SEO_PAGE_SIZE));

  const erro = produtos.error ?? dashboard.error;

  function aplicarFiltro(code: SeoStatusCode | null) {
    setStatus(code);
    setPage(0);
  }

  function recalcular(id: string) {
    recalc.mutate(id, {
      onSuccess: (data) => {
        toast.success(
          data?.seo_score === undefined
            ? 'Nota recalculada.'
            : `Nota recalculada: ${data.seo_score}.`,
        );
      },
      onError: (e: unknown) => {
        toast.error('Não foi possível recalcular.', { description: sanitizeError(e) });
      },
    });
  }

  return (
    <>
      <PageSEO
        title="SEO do catálogo"
        description="Nota de SEO dos produtos, o que falta em cada um e recálculo sob demanda."
        path="/admin/seo-catalogo"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <TrendingUp className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-seo-catalogo"
              className="font-display text-3xl font-bold tracking-tight"
            >
              SEO do catálogo
            </h1>
            <p className="text-muted-foreground">
              Quais produtos estão mal preparados para busca e o que falta em cada um
            </p>
          </div>
        </div>

        {erro && (
          <Card className="border-destructive/40">
            <CardContent className="py-4 text-sm">
              <p className="font-medium text-destructive">Não foi possível ler o estado de SEO.</p>
              <p className="mt-1 text-muted-foreground">
                {sanitizeError(erro)} As funções de leitura entram em produção com a migration{' '}
                <code>20261206163000_fix_seo_score_e_rpcs</code>.
              </p>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Nota média do catálogo
              </CardTitle>
            </CardHeader>
            <CardContent>
              {dashboard.isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <p data-testid="kpi-score-medio" className="text-3xl font-bold">
                  {resumo ? resumo.scoreMedio.toFixed(1) : '--'}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Produtos no filtro
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p data-testid="kpi-total" className="text-3xl font-bold">
                {counters.total}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Com meta title
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p data-testid="kpi-pct-meta-title" className="text-3xl font-bold">
                {resumo ? `${resumo.pctMetaTitle}%` : '--'}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Com schema.org
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p data-testid="kpi-pct-schema" className="text-3xl font-bold">
                {resumo ? `${resumo.pctSchemaJson}%` : '--'}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FILTROS.map((f) => (
            <Button
              key={f.label}
              size="sm"
              variant={status === f.code ? 'default' : 'outline'}
              onClick={() => aplicarFiltro(f.code)}
            >
              {f.label}
            </Button>
          ))}
          <form
            className="ml-auto flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setBuscaAplicada(busca);
              setPage(0);
            }}
          >
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome ou SKU"
              aria-label="Buscar por nome ou SKU"
              className="h-9 w-48"
            />
            <Button type="submit" size="sm" variant="outline" className="gap-1.5">
              <Search className="h-3.5 w-3.5" />
              Buscar
            </Button>
          </form>
        </div>

        {produtos.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Nenhum produto neste filtro.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="space-y-2">
              {rows.map((p) => (
                <ProductRow
                  key={p.id}
                  product={p}
                  onRecalc={recalcular}
                  recalculando={recalc.isPending}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                Página {page + 1} de {totalPaginas} · {counters.total} produto(s)
              </span>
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
                  disabled={page + 1 >= totalPaginas}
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
      </div>
    </>
  );
}
