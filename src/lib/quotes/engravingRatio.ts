/**
 * E745 — aviso ao vendedor quando a gravação do item passa de 50% do valor dele.
 * Só informa: não entra na validação nem no salvamento do orçamento.
 */
import { calculateItemDiscount } from '@/hooks/quotes/quoteHelpers';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { calculateItemPersonalizationTotal } from '@/logic/quotes/calculations';
import { roundMoney } from '@/lib/money';

export const ENGRAVING_WARNING_RATIO = 0.5;

/**
 * Valor do item = quantidade × preço, já com o desconto da linha e sem a gravação.
 * Gravação = soma de todas as cobranças de gravação do item.
 */
export function isEngravingAboveLimit(item: QuoteItem): boolean {
  const product = item.quantity * item.unit_price;
  const engraving = calculateItemPersonalizationTotal(item);
  if (!Number.isFinite(product) || product < 0 || !Number.isFinite(engraving)) return false;
  const value = product - calculateItemDiscount(item, product);
  // Compara em centavos, sem arredondar o percentual.
  return (
    Math.round(roundMoney(engraving) * 100) >
    Math.round(roundMoney(value) * 100) * ENGRAVING_WARNING_RATIO
  );
}
