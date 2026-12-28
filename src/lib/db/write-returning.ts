/**
 * Colunas devolvidas por uma escrita. Tabela com coluna que `authenticated` não lê (custo em
 * `products`, credencial em `suppliers`): devolver a linha inteira daria "permission denied".
 */
const RETURNING: Readonly<Record<string, string>> = {
  products: 'id, sku, name, updated_at',
  suppliers: 'id, name, updated_at',
};

export function writeReturning(table: string): string | undefined {
  return Object.hasOwn(RETURNING, table) ? RETURNING[table] : undefined;
}
