/**
 * CatalogTagsAuditPanel — tags do catálogo: quais existem e quais estão vazias.
 *
 * Primeiro consumidor de `v_tags_public` e `v_product_tags_public` no front.
 * Montado dentro do ClassificationAuditManager porque tag é classificação de
 * produto: tag vazia e contador inflado são achados de auditoria de cadastro.
 *
 * `usage_count` é um contador denormalizado na tabela de tags. Quando a soma
 * dele passa do total real de vínculos, as contagens exibidas no catálogo
 * prometem mais produtos do que a listagem entrega.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, Tags } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCatalogTags, type CatalogTagRow } from '@/hooks/products/useCatalogTags';

export interface TagsResumo {
  total: number;
  semProduto: number;
  pctSemProduto: number;
  somaContador: number;
  vinculosReais: number;
  /** Positivo = contador promete mais produtos do que existe de vínculo. */
  inflado: number;
}

/** Resumo do estado das tags. `vinculosReais` vem contado do banco. */
export function resumirTags(tags: CatalogTagRow[], vinculosReais: number): TagsResumo {
  const total = tags.length;
  const semProduto = tags.filter((t) => (t.usage_count ?? 0) === 0).length;
  const somaContador = tags.reduce((acc, t) => acc + (t.usage_count ?? 0), 0);

  return {
    total,
    semProduto,
    pctSemProduto: total === 0 ? 0 : Math.round((semProduto / total) * 1000) / 10,
    somaContador,
    vinculosReais,
    inflado: somaContador - vinculosReais,
  };
}

export function CatalogTagsAuditPanel() {
  const { tags, vinculosReais, isLoading, error, refetch } = useCatalogTags();
  const [busca, setBusca] = useState('');
  const [soVazias, setSoVazias] = useState(false);

  const resumo = useMemo(() => resumirTags(tags, vinculosReais), [tags, vinculosReais]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const base = soVazias ? tags.filter((t) => (t.usage_count ?? 0) === 0) : tags;
    if (!termo) return base;
    return base.filter((t) =>
      [t.name, t.slug].filter(Boolean).some((campo) => String(campo).toLowerCase().includes(termo)),
    );
  }, [tags, busca, soVazias]);

  return (
    <Card data-testid="catalog-tags-audit-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Tags className="h-4 w-4 text-muted-foreground" />
          Tags do catálogo
          {!isLoading && !error && (
            <Badge variant="secondary" className="text-xs" data-testid="tags-total">
              {resumo.total} tags · {resumo.vinculosReais.toLocaleString('pt-BR')} vínculos
            </Badge>
          )}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Tag sem produto leva o cliente a uma listagem vazia. O contador de uso é denormalizado:
          quando a soma passa do total real de vínculos, o catálogo promete mais do que entrega.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        {error ? (
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5" />
              Não foi possível carregar as tags: {error.message}
            </p>
            <Button size="sm" variant="outline" onClick={refetch} data-testid="tags-retry">
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="tags-loading">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : resumo.total === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="tags-empty">
            Nenhuma tag cadastrada.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Tags</p>
                <p className="text-lg font-semibold">{resumo.total}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Sem produto</p>
                <p className="text-lg font-semibold" data-testid="tags-sem-produto">
                  {resumo.semProduto}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({resumo.pctSemProduto}%)
                  </span>
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Vínculos reais</p>
                <p className="text-lg font-semibold">
                  {resumo.vinculosReais.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Contador inflado</p>
                <p
                  className={
                    resumo.inflado > 0
                      ? 'text-lg font-semibold text-amber-600'
                      : 'text-lg font-semibold'
                  }
                  data-testid="tags-inflado"
                >
                  {resumo.inflado > 0 ? `+${resumo.inflado.toLocaleString('pt-BR')}` : '0'}
                </p>
              </div>
            </div>

            {resumo.inflado > 0 && (
              <p
                className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs text-amber-700 dark:text-amber-400"
                data-testid="tags-alerta-contador"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />A soma de `usage_count` (
                {resumo.somaContador.toLocaleString('pt-BR')}) está{' '}
                {resumo.inflado.toLocaleString('pt-BR')} acima dos vínculos reais (
                {resumo.vinculosReais.toLocaleString('pt-BR')}).
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar tag por nome ou slug"
                className="h-8 max-w-xs text-xs"
                data-testid="tags-busca"
              />
              {resumo.semProduto > 0 && (
                <Button
                  size="sm"
                  variant={soVazias ? 'default' : 'outline'}
                  onClick={() => setSoVazias((v) => !v)}
                  data-testid="tags-toggle-vazias"
                >
                  Só tags sem produto
                </Button>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                {visiveis.length} de {resumo.total}
              </span>
            </div>

            <div className="flex flex-wrap gap-2" data-testid="tags-lista">
              {visiveis.map((tag) => {
                const uso = tag.usage_count ?? 0;
                return (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                    title={tag.description ?? undefined}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border"
                      style={tag.color_hex ? { backgroundColor: tag.color_hex } : undefined}
                    />
                    <span className="font-medium">{tag.name ?? '(sem nome)'}</span>
                    {uso === 0 ? (
                      <Badge variant="outline" className="h-4 px-1 text-[10px] text-amber-600">
                        vazia
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">{uso.toLocaleString('pt-BR')}</span>
                    )}
                  </span>
                );
              })}
            </div>

            {visiveis.length === 0 && (
              <p className="text-xs text-muted-foreground" data-testid="tags-sem-resultado">
                Nenhuma tag para esse filtro.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
