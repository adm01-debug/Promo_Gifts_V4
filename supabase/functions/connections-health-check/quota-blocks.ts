/** Resumo das chamadas de IA barradas por cota na última hora. */
export function quotaBlockedSummary(rows: { user_id: string | null }[]): string | null {
  if (rows.length === 0) return null;
  const people = new Set(rows.map((r) => r.user_id)).size;
  const attempts = rows.length === 1 ? "1 pedido de IA barrado" : `${rows.length} pedidos de IA barrados`;
  const who = people === 1 ? "1 pessoa" : `${people} pessoas`;
  return `${attempts} por cota na última hora (${who}). Ajuste o limite em Consumo de IA.`;
}
