/**
 * ProductPropertiesGapPanel — produtos sem propriedade cadastrada.
 *
 * POR QUE EXISTE: `public.vw_products_with_properties` tem 8.481 produtos em
 * produção e nenhuma tela a lia. Produto com `property_count = 0` não entra em
 * nenhum filtro por propriedade do site — era 1.112 em 2026-12-07, ou seja
 * 13% do catálogo invisível para quem filtra por característica.
 *
 * Mora dentro do painel de Qualidade porque é exatamente isso: lacuna de
 * cadastro que custa venda.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, ListFilter, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useProductsWithoutProperties } from '@/hooks/products/useProductsWithoutProperties';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function pctSemPropriedade(total: number, sem: number): number {
  if (total <= 0) return 0;
  return Math.round((sem / total) * 1000) / 10;
}

export function ProductPropertiesGapPanel() {
  const [busca, setBusca] = useState('');
  const { summary, rows, truncada, isLoading, error, refetch } = useProductsWithoutProperties();

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return rows;
    return rows.filter(
      (row) =>
        (row.name ?? '').toLowerCase().includes(termo) ||
        (row.sku ?? '').toLowerCase().includes(termo) ||
        (row.supplier_reference ?? '').toLowerCase().includes(termo),
    );
  }, [rows, busca]);

  return (
    <Card data-testid="properties-gap-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <ListFilter className="h-4 w-4 text-muted-foreground" />
          Produtos sem propriedade
          <span className="text-[11px] font-normal text-muted-foreground">
            sem propriedade cadastrada o produto não aparece em filtro por característica
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Não foi possível carregar as propriedades: {error.message}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={refetch}
              data-testid="properties-gap-retry"
            >
              <RefreshCw className="mr-1 h-3 w-3" /> Tentar de novo
            </Button>
          </div>
        ) : isLoading || !summary ? (
          <div className="space-y-2" data-testid="properties-gap-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : summary.semPropriedade === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="properties-gap-empty">
            Todos os {integer.format(summary.total)} produtos têm ao menos uma propriedade
            cadastrada.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300"
                data-testid="properties-gap-total"
              >
                {integer.format(summary.semPropriedade)} de {integer.format(summary.total)} sem
                propriedade ({pctSemPropriedade(summary.total, summary.semPropriedade)}%)
              </span>
              <span className="rounded-full border border-border/60 px-2 py-0.5">
                térmicos: {integer.format(summary.termicos)}
              </span>
              <span className="rounded-full border border-border/60 px-2 py-0.5">
                premium: {integer.format(summary.premium)}
              </span>
              {truncada && (
                <span data-testid="properties-gap-truncada">
                  lista limitada aos {integer.format(rows.length)} primeiros
                </span>
              )}
            </div>

            <Input
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Filtrar por produto, SKU ou referência do fornecedor…"
              className="h-8 text-xs"
              aria-label="Filtrar produtos sem propriedade"
            />

            <div className="overflow-x-auto">
              <table className="w-full text-xs" aria-label="Produtos sem propriedade cadastrada">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-1 pr-3 font-medium">
                      Produto
                    </th>
                    <th scope="col" className="py-1 pr-3 font-medium">
                      SKU
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Referência do fornecedor
                    </th>
                  </tr>
                </thead>
                <tbody data-testid="properties-gap-rows">
                  {visiveis.map((row) => (
                    <tr key={row.id ?? row.sku} className="border-b last:border-0">
                      <td className="py-1 pr-3 font-medium">{row.name ?? '—'}</td>
                      <td className="py-1 pr-3">{row.sku ?? '—'}</td>
                      <td className="py-1">{row.supplier_reference ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visiveis.length === 0 && (
                <p
                  className="py-3 text-xs text-muted-foreground"
                  data-testid="properties-gap-sem-resultado"
                >
                  Nenhum produto para esse filtro.
                </p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
