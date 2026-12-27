import { evaluateKitStock } from '@/hooks/kit-builder/useKitStockValidation';
import type { KitItem } from '@/lib/kit-builder';
import { logger } from '@/lib/logger';

type StockData = Parameters<typeof evaluateKitStock>[0];

/**
 * Anota o estoque em cada item do catálogo. `null` (desconhecido) e `0` (sem estoque)
 * nunca podem ser confundidos — mesma semântica de `evaluateKitStock`. Quando as
 * retentativas se esgotam a consulta erra e o dado nunca chega: sem tratar à parte,
 * `stock` ficaria `undefined` (lido como "carregando") para sempre.
 */
export function applyItemStock(items: KitItem[], data: StockData, errored: boolean): KitItem[] {
  // Recarga que falha mantém o que já estava na tela.
  if (errored && !data) {
    logger.warn('[KitBuilder] Estoque desconhecido: a consulta falhou', {
      product_count: items.length,
    });
    return items.map((item) => ({ ...item, stock: null }));
  }
  if (!data) return items;
  const { stockByProduct, unknownProductIds } = evaluateKitStock(data, items, null, 1);
  if (unknownProductIds.size > 0) {
    logger.warn('[KitBuilder] Estoque desconhecido em parte do catálogo', {
      product_count: unknownProductIds.size,
    });
  }
  return items.map((item) => ({
    ...item,
    stock: unknownProductIds.has(item.id) ? null : (stockByProduct.get(item.id) ?? 0),
  }));
}
