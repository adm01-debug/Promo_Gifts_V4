/**
 * Peso da gravação no item: acima deste limite o vendedor é avisado (sem bloqueio e nunca
 * na proposta do cliente). 0,5 = a gravação passa da metade do valor dos produtos.
 */

import { toCents } from '@/lib/money';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

export const ENGRAVING_SHARE_WARNING = 0.5;

type ItemComGravacao = Pick<QuoteItem, 'personalizations' | 'quantity' | 'unit_price'>;

/** Percentual a mostrar quando passa do limite; `null` quando não passa. */
export function engravingShareAboveLimit(item: ItemComGravacao): number | null {
  const valorItem = item.quantity * item.unit_price;
  if (!(valorItem > 0)) return null;

  // Total oficial de cada gravação: o maior entre a gravação e o setup. A do fornecedor não é cobrada.
  const gravacao = (item.personalizations ?? [])
    .filter((p) => !p.supplier_engraved)
    .reduce((soma, p) => {
      // total_cost 0/negativo é "não veio", não "gravação grátis".
      if (typeof p.total_cost === 'number' && Number.isFinite(p.total_cost) && p.total_cost > 0) {
        return soma + p.total_cost;
      }
      const setup = p.setup_cost ?? 0;
      // O "maior entre gravação e setup" é referência de aviso: a regra é contar a
      // gravação quando ela veio, senão o setup. O unit_cost × qty não entra aqui.
      return soma + setup;
    }, 0);

  if (toCents(gravacao) <= toCents(valorItem) * ENGRAVING_SHARE_WARNING) return null;
  return Math.ceil((toCents(gravacao) * 100) / toCents(valorItem));
}
