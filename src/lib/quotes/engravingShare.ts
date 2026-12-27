/**
 * Peso da gravação no item: acima deste limite o vendedor é avisado (sem bloqueio e nunca
 * na proposta do cliente). 0,5 = a gravação passa da metade do valor dos produtos.
 */
import { calcPersonalizationTotalCost } from './templateTotal';
import { toCents } from '@/lib/money';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

export const ENGRAVING_SHARE_WARNING = 0.5;

type ItemComGravacao = Pick<QuoteItem, 'personalizations' | 'quantity' | 'unit_price'>;

/** Percentual a mostrar quando passa do limite; `null` quando não passa. */
export function engravingShareAboveLimit(item: ItemComGravacao): number | null {
  const valorItem = item.quantity * item.unit_price;
  if (!(valorItem > 0)) return null;

  // Total oficial de cada gravação: o maior entre gravação e setup. A do fornecedor não é cobrada.
  const gravacao = (item.personalizations ?? [])
    .filter((p) => !p.supplier_engraved)
    .reduce(
      (soma, p) =>
        soma +
        (p.total_cost ??
          calcPersonalizationTotalCost(
            { unitCost: p.unit_cost, setupCost: p.setup_cost },
            item.quantity,
          )),
      0,
    );

  if (toCents(gravacao) <= toCents(valorItem) * ENGRAVING_SHARE_WARNING) return null;
  return Math.ceil((toCents(gravacao) * 100) / toCents(valorItem));
}
