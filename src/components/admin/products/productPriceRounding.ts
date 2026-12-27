import { roundMoney } from '@/lib/money';

export function suggestedSalePrice(costPrice: number, markupPercent: number): number {
  return roundMoney(costPrice * (1 + markupPercent / 100));
}

/** Custo no centavo, como a coluna numeric(10,2) grava; `null` quando não sobra valor positivo. */
export function toSafeCostPrice(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = roundMoney(value);
  return rounded > 0 ? rounded : null;
}
