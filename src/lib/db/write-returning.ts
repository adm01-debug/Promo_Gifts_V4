/**
 * Colunas devolvidas por uma escrita. `products.cost_price` não é legível por `authenticated`
 * (custo é restrito): devolver a linha inteira daria "permission denied" ao salvar.
 */
export function writeReturning(table: string): string | undefined {
  return table === 'products' ? 'id, sku, name, updated_at' : undefined;
}
