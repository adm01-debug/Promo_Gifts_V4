/**
 * Aviso de estoque acabando no próprio item do orçamento (E746).
 *
 * Mesma regra do catálogo (`getCatalogStockStatus`) e mesmo cache de saldo do
 * seletor de cor. Sem saldo conhecido (carregando, erro, variação não
 * identificada ou sem registro) não mostra nada: nunca inventa número.
 * Só informa, não bloqueia a venda.
 */
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';

import { useExternalVariantStock } from '@/hooks/products/useExternalVariantStock';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { CATALOG_STOCK_STATUS_LABEL, getCatalogStockStatus } from '@/lib/catalog-stock-status';
import { dbInvoke } from '@/lib/db/postgrest';
import { cn } from '@/lib/utils';

interface QuoteItemStockWarningProps {
  item: Pick<
    QuoteItem,
    'product_id' | 'product_variant_id' | 'color_name' | 'size_code' | 'min_quantity'
  >;
}

export function QuoteItemStockWarning({ item }: QuoteItemStockWarningProps) {
  const { product_id, product_variant_id, color_name, size_code } = item;
  const { data: variants } = useExternalVariantStock(product_id || undefined);

  // Produto sem nenhuma variação ativa: o saldo é o do próprio produto.
  const { data: productStock } = useQuery({
    queryKey: ['quote-item-product-stock', product_id],
    queryFn: async () => {
      const result = await dbInvoke<{ stock_quantity: number | null }>({
        table: 'products',
        operation: 'select',
        select: 'stock_quantity',
        filters: { id: product_id },
        limit: 1,
      });
      return result.records[0]?.stock_quantity ?? null;
    },
    enabled: !!product_id && variants?.length === 0,
    staleTime: 15 * 60 * 1000,
  });

  if (!variants) return null;

  let stock: number | null | undefined = productStock;
  if (variants.length > 0) {
    // Item antigo sem id de variação: só vale se cor/tamanho apontarem uma única.
    const matches = variants.filter((v) =>
      product_variant_id
        ? v.id === product_variant_id
        : (!color_name || v.color_name === color_name) &&
          (!size_code || v.size_code === size_code),
    );
    stock = matches.length === 1 ? matches[0].stock_quantity : null;
  }
  if (typeof stock !== 'number') return null;

  const status = getCatalogStockStatus(stock, undefined, item.min_quantity);
  if (status === 'in-stock') return null;

  return (
    <span
      data-testid="quote-item-stock-warning"
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-medium',
        status === 'out-of-stock' ? 'text-destructive' : 'text-warning',
      )}
    >
      <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
      {CATALOG_STOCK_STATUS_LABEL[status]}
      {stock > 0 && ` · ${stock.toLocaleString('pt-BR')} un.`}
    </span>
  );
}
