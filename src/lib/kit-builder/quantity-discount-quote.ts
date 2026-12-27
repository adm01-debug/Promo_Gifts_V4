/** Desconto da faixa conferido na hora de criar o orçamento, sem cache de tela. */
import { todayInSaoPaulo } from '@/lib/lead-time/formatDate';
import { applyKitDiscount, findKitDiscountTier, type KitDiscountResult } from './quantity-discount';
import { fetchKitDiscountCap, fetchKitDiscountSettings } from './quantity-discount-api';
import type { KitType } from './types';

export async function resolveKitQuoteDiscount(input: {
  kitType: KitType;
  kitQuantity: number;
  subtotal: number;
  userId: string;
  /** Supervisor ou acima: o banco não limita o desconto dele. */
  unlimited: boolean;
}): Promise<KitDiscountResult | null> {
  const { tiers } = await fetchKitDiscountSettings();
  const tier = findKitDiscountTier(tiers, {
    kitType: input.kitType,
    kitQuantity: input.kitQuantity,
    today: todayInSaoPaulo(),
  });
  if (!tier) return null;
  const cap = input.unlimited ? null : await fetchKitDiscountCap(input.userId);
  return applyKitDiscount(input.subtotal, tier.percent, cap);
}
