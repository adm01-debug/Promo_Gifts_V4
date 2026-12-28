const PREFIX = 'date:';

/**
 * Data de entrega gravada no orçamento como `date:AAAA-MM-DD`.
 * Valor fora do formato devolve `undefined`: `Invalid Date` derruba a tela ao formatar.
 */
export function parseStoredDeliveryDate(stored: string): Date | undefined {
  if (!stored.startsWith(PREFIX)) return undefined;
  const date = new Date(`${stored.slice(PREFIX.length)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
