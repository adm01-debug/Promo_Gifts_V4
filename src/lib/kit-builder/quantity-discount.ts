/**
 * Desconto por quantidade de kit: faixas "a partir de N kits", para todos os
 * kits ou por tipo, com vigência. Regras puras; a leitura fica em
 * `quantity-discount-api.ts`.
 */
import { z } from 'zod';
import { fromCents, toCents } from './money';
import type { KitType } from './types';

export const KIT_DISCOUNT_SETTING_KEY = 'kit_quantity_discounts';
/** Quantidades sugeridas no montador e na prévia da administração. */
export const KIT_QUANTITY_PRESETS = [50, 100, 200, 500, 1000] as const;

export const KIT_TYPE_OPTIONS: ReadonlyArray<{ value: KitType; label: string }> = [
  { value: 'montado', label: 'Montado' },
  { value: 'original', label: 'Original' },
  { value: 'simples', label: 'Simples' },
];

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const kitDiscountTierSchema = z.object({
  id: z.string().min(1),
  /** `null` = vale para todos os kits. */
  kit_type: z.enum(['montado', 'original', 'simples']).nullable(),
  min_quantity: z.number().int().min(1),
  percent: z.number().gt(0).max(100),
  active: z.boolean(),
  valid_from: isoDay.nullable(),
  valid_until: isoDay.nullable(),
});

export type KitDiscountTier = z.infer<typeof kitDiscountTierSchema>;

/** Valor gravado em `system_settings`; entrada ilegível é descartada, nunca vira desconto. */
export function parseKitDiscountTiers(value: unknown): KitDiscountTier[] {
  const list = z.object({ tiers: z.array(z.unknown()) }).safeParse(value);
  if (!list.success) return [];
  return list.data.tiers.flatMap((entry) => {
    const tier = kitDiscountTierSchema.safeParse(entry);
    return tier.success ? [tier.data] : [];
  });
}

export function isTierInForce(tier: KitDiscountTier, today: string): boolean {
  return (
    tier.active &&
    (tier.valid_from === null || tier.valid_from <= today) &&
    (tier.valid_until === null || today <= tier.valid_until)
  );
}

/**
 * Faixa que vale para a quantidade. A faixa do tipo do kit vale sobre a geral;
 * enquanto o tipo não atingiu a primeira faixa dele, vale a geral.
 */
export function findKitDiscountTier(
  tiers: readonly KitDiscountTier[],
  query: { kitType: KitType; kitQuantity: number; today: string },
): KitDiscountTier | null {
  const reached = tiers.filter(
    (tier) => isTierInForce(tier, query.today) && tier.min_quantity <= query.kitQuantity,
  );
  const highest = (kitType: KitType | null) =>
    reached
      .filter((tier) => tier.kit_type === kitType)
      .sort((a, b) => b.min_quantity - a.min_quantity)[0] ?? null;
  return highest(query.kitType) ?? highest(null);
}

/** Outra faixa ativa do mesmo grupo, mesma quantidade inicial e vigência cruzada. */
export function findOverlappingTier(
  tiers: readonly KitDiscountTier[],
  draft: KitDiscountTier,
): KitDiscountTier | null {
  if (!draft.active) return null;
  const starts = (tier: KitDiscountTier) => tier.valid_from ?? '0000-01-01';
  const ends = (tier: KitDiscountTier) => tier.valid_until ?? '9999-12-31';
  return (
    tiers.find(
      (tier) =>
        tier.id !== draft.id &&
        tier.active &&
        tier.kit_type === draft.kit_type &&
        tier.min_quantity === draft.min_quantity &&
        starts(tier) <= ends(draft) &&
        starts(draft) <= ends(tier),
    ) ?? null
  );
}

/** Teto de desconto do vendedor; `null` = sem teto (supervisor ou acima). */
export interface KitDiscountCap {
  maxPercent: number;
  maxAmount: number | null;
}

export interface KitDiscountResult {
  /** Percentual da faixa cadastrada. */
  tierPercent: number;
  /** Percentual realmente aplicado, já limitado pela alçada do vendedor. */
  percent: number;
  amount: number;
  total: number;
  limitedBySeller: boolean;
}

/**
 * O desconto da faixa conta dentro do limite do vendedor: o orçamento tem um
 * só campo de desconto e o banco recusa o que passar do limite. Mesmo
 * arredondamento do banco (`ROUND(subtotal * percent / 100, 2)`).
 */
export function applyKitDiscount(
  subtotal: number,
  tierPercent: number,
  cap: KitDiscountCap | null,
): KitDiscountResult {
  const subtotalCents = toCents(subtotal);
  let basisPoints = Math.round(tierPercent * 100);
  if (cap) {
    basisPoints = Math.min(basisPoints, Math.floor(cap.maxPercent * 100));
    if (cap.maxAmount !== null && subtotalCents > 0) {
      basisPoints = Math.min(
        basisPoints,
        Math.floor((toCents(cap.maxAmount) * 10_000) / subtotalCents),
      );
    }
  }
  basisPoints = Math.max(0, basisPoints);
  const amountCents = Math.round((subtotalCents * basisPoints) / 10_000);
  return {
    tierPercent,
    percent: basisPoints / 100,
    amount: fromCents(amountCents),
    total: fromCents(subtotalCents - amountCents),
    limitedBySeller: basisPoints < Math.round(tierPercent * 100),
  };
}
