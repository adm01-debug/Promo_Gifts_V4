/** Resumo das chamadas de IA recusadas por falta de saldo no provedor (HTTP 402). */
export function providerNoCreditSummary(rows: { function_name: string | null }[]): string | null {
  if (rows.length === 0) return null;
  const calls =
    rows.length === 1 ? '1 chamada de IA recusada' : `${rows.length} chamadas de IA recusadas`;
  const where = [...new Set(rows.map((r) => r.function_name).filter(Boolean))].sort().join(', ');
  return `${calls} por falta de saldo no provedor na última hora (${where}). Recarregue a conta do provedor.`;
}
