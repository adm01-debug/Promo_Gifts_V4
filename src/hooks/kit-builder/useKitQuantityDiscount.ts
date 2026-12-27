/**
 * Desconto por quantidade para o montador: `discountFor` devolve `null` quando
 * nenhuma faixa cadastrada vale para a quantidade.
 */
import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { SELLER_DISCOUNT_LIMITS_KEY } from '@/hooks/quotes/useSellerDiscountLimits';
import { todayInSaoPaulo } from '@/lib/lead-time/formatDate';
import {
  applyKitDiscount,
  findKitDiscountTier,
  isTierInForce,
  type KitDiscountResult,
} from '@/lib/kit-builder/quantity-discount';
import {
  fetchKitDiscountCap,
  fetchKitDiscountSettings,
} from '@/lib/kit-builder/quantity-discount-api';
import type { KitType } from '@/lib/kit-builder/types';

export const KIT_DISCOUNT_QUERY_KEY = ['kit-quantity-discounts'] as const;

export type KitDiscountFor = (kitQuantity: number, subtotal: number) => KitDiscountResult | null;

export function useKitDiscountSettings() {
  return useQuery({
    queryKey: KIT_DISCOUNT_QUERY_KEY,
    queryFn: fetchKitDiscountSettings,
    staleTime: 5 * 60 * 1000,
  });
}

export function useKitQuantityDiscount(kitType: KitType) {
  const { user, isSupervisorOrAbove } = useAuth();
  const settings = useKitDiscountSettings();
  const tiers = settings.data?.tiers;
  const today = todayInSaoPaulo();
  const hasTiers = !!tiers?.some((tier) => isTierInForce(tier, today));
  const userId = user?.id;
  const cap = useQuery({
    queryKey: [SELLER_DISCOUNT_LIMITS_KEY, userId ?? 'anon', 'kit-cap'],
    queryFn: () => fetchKitDiscountCap(userId ?? ''),
    enabled: hasTiers && !!userId && !isSupervisorOrAbove,
  });
  const sellerCap = isSupervisorOrAbove ? null : cap.data;

  const discountFor = useCallback<KitDiscountFor>(
    (kitQuantity, subtotal) => {
      const tier = findKitDiscountTier(tiers ?? [], { kitType, kitQuantity, today });
      if (!tier || sellerCap === undefined || !(subtotal > 0)) return null;
      return applyKitDiscount(subtotal, tier.percent, sellerCap);
    },
    [tiers, kitType, today, sellerCap],
  );

  return { discountFor, isError: settings.isError || cap.isError };
}
