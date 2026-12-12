/**
 * CatalogQualityPanel — qualidade do cadastro de produtos.
 *
 * POR QUE EXISTE: a RPC `fn_products_quality_dashboard()` já estava em
 * produção, com EXECUTE para `authenticated`, e nenhuma tela a chamava.
 * Quanto do catálogo tem imagem, dimensão, peso, NCM e descrição — e quantos
 * produtos esperam enriquecimento por IA — não aparecia em lugar nenhum.
 *
 * A apuração é do servidor, sobre a base inteira, não sobre a página aberta.
 */
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogQuality } from '@/hooks/products/useCatalogQuality';
import { CatalogAttributeBackfill } from './CatalogAttributeBackfill';
import { ProductPropertiesGapPanel } from './ProductPropertiesGapPanel';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** Rótulos em PT-BR para as chaves que a RPC devolve em cobertura_pct. */
const COVERAGE_LABELS: Record<string, string> = {
  image: 'Imagem',
  dimensions: 'Dimensões',
  weight: 'Peso',
  ncm: 'NCM',
  ipi_rate: 'Alíquota de IPI',
  description: 'Descrição',
  ai_desc: 'Descrição por IA',
  slug: 'Slug',
};

/** Abaixo de 80% a lacuna já atrapalha operação (frete, fiscal, vitrine). */
const COVERAGE_WARN = 80;

function labelFor(key: string) {
  return COVERAGE_LABELS[key] ?? key;
}

export function CatalogQualityPanel() {
  const { data, isLoading, isError } = useCatalogQuality();

  if (isLoading) {
    return (
      <div className="space-y-4" data-testid="catalog-quality-loading">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="text-sm text-muted-foreground" data-testid="catalog-quality-error">
            Não foi possível carregar a qualidade do cadastro.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="text-sm text-muted-foreground" data-testid="catalog-quality-empty">
            Sem dados de qualidade ainda.
          </p>
        </CardContent>
      </Card>
    );
  }

  const coverage = Object.entries(data.cobertura_pct)
    .map(([key, pct]) => ({ key, label: labelFor(key), pct: Number(pct) || 0 }))
    .sort((a, b) => a.pct - b.pct);
  const lacunas = coverage.filter((c) => c.pct < COVERAGE_WARN);

  return (
    <div className="space-y-4" data-testid="catalog-quality-panel">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Produtos cadastrados</p>
            <p className="font-display text-2xl font-bold">{integer.format(data.totais.total)}</p>
            <p className="text-xs text-muted-foreground">
              {integer.format(data.totais.ativos)} ativos · {integer.format(data.totais.inativos)}{' '}
              inativos
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Campos abaixo de {COVERAGE_WARN}%</p>
            <p className="font-display text-2xl font-bold">{lacunas.length}</p>
            <p className="text-xs text-muted-foreground">
              {lacunas.length ? lacunas.map((l) => l.label).join(', ') : 'nenhum campo pendente'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Na fila de IA</p>
            <p className="font-display text-2xl font-bold">
              {integer.format(data.ai_queue.pending)}
            </p>
            <p className="text-xs text-muted-foreground">
              {integer.format(data.ai_queue.done)} concluídos ·{' '}
              {integer.format(data.ai_queue.error)} com erro
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sem meta / sem slug</p>
            <p className="font-display text-2xl font-bold">
              {integer.format(data.seo.sem_meta)} / {integer.format(data.seo.sem_slug)}
            </p>
            <p className="text-xs text-muted-foreground">buscadores e vitrine</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            Cobertura por campo do cadastro
          </CardTitle>
          <CardDescription>
            Percentual dos produtos ativos com o campo preenchido. Abaixo de {COVERAGE_WARN}% a
            lacuna já afeta frete, fiscal ou vitrine.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {coverage.map((c) => (
            <div key={c.key} className="space-y-1" data-testid={`coverage-${c.key}`}>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium">
                  {c.label}
                  {c.pct < COVERAGE_WARN && (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  )}
                </span>
                <span className="text-xs text-muted-foreground">{c.pct.toFixed(1)}%</span>
              </div>
              <Progress value={c.pct} className="h-2" />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              Nota do nome dos produtos
            </CardTitle>
            <CardDescription>
              Nome bem formado vende melhor na busca. C = precisa de revisão.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {Object.entries(data.nome_grade).map(([grade, qtd]) => (
              <Badge
                key={grade}
                variant={grade === 'A' ? 'secondary' : 'outline'}
                className="gap-1"
                data-testid={`nome-grade-${grade}`}
              >
                {grade}: {integer.format(Number(qtd) || 0)}
              </Badge>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Produtos por fornecedor</CardTitle>
            <CardDescription>Total cadastrado e quanto está ativo.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.por_fornecedor.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum fornecedor com produtos.</p>
            )}
            {data.por_fornecedor.map((s) => (
              <div
                key={s.supplier}
                className="flex items-center justify-between text-sm"
                data-testid="supplier-row"
              >
                <span className="mr-2 flex-1 truncate font-medium">{s.supplier}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {integer.format(s.ativos)} ativos de {integer.format(s.total)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <ProductPropertiesGapPanel />

      {/* A lacuna que os painéis acima medem é fechada aqui:
          `fn_backfill_product_attributes_safe` preenche cor, capacidade e medidas pelo nome. */}
      <CatalogAttributeBackfill />

      {data.snapshot_at && (
        <p className="text-[10px] text-muted-foreground/70">
          Apurado em {new Date(data.snapshot_at).toLocaleString('pt-BR')} · estoque:{' '}
          {integer.format(data.estoque.com)} com saldo, {integer.format(data.estoque.ruptura)} em
          ruptura
        </p>
      )}
    </div>
  );
}
