/**
 * Alguns fornecedores cadastram o mesmo produto duas vezes, por tabela de preço:
 * `SKU` e `SKU-900`. Nas listas de novidade ele aparece uma vez só (o de menor
 * preço). Os dois cadastros continuam ativos.
 */
interface PriceVariantRow {
  product_id: string;
  product_sku: string | null;
  product_name: string;
  supplier_id: string | null;
  base_price: number | null;
}

const SUFFIX = '-900';

function pairKey(row: PriceVariantRow, sku: string): string {
  return JSON.stringify([row.supplier_id, row.product_name, sku]);
}

export function dedupePriceVariants<T extends PriceVariantRow>(rows: T[]): T[] {
  const bases = new Map<string, T>();
  for (const row of rows) {
    if (row.product_sku && !row.product_sku.endsWith(SUFFIX)) {
      bases.set(pairKey(row, row.product_sku), row);
    }
  }
  const hidden = new Set<string>();
  for (const row of rows) {
    if (!row.product_sku?.endsWith(SUFFIX)) continue;
    const base = bases.get(pairKey(row, row.product_sku.slice(0, -SUFFIX.length)));
    if (!base) continue;
    const variantIsCheaper = (row.base_price ?? Infinity) < (base.base_price ?? Infinity);
    hidden.add(variantIsCheaper ? base.product_id : row.product_id);
  }
  return hidden.size === 0 ? rows : rows.filter((row) => !hidden.has(row.product_id));
}
