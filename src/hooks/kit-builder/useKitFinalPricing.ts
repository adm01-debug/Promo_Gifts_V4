/**
 * Preço do kit como o vendedor vai cobrar: itens, caixa e gravação, menos o
 * desconto por quantidade. Uma conta só para o resumo e para a barra do celular.
 */
import { useKitQuantityDiscount } from '@/hooks/kit-builder/useKitQuantityDiscount';
import { calculateTotalKitPrice } from '@/lib/kit-builder/price-calculator';
import { hasKnownKitPrices } from '@/lib/kit-builder/pricing-availability';
import type { KitState } from '@/lib/kit-builder/types';

export function useKitFinalPricing(kitState: KitState, kitQuantity: number) {
  const pricesKnown = hasKnownKitPrices(kitState);
  const pricing = calculateTotalKitPrice(
    kitState.box,
    kitState.items,
    kitState.personalization,
    kitQuantity,
  );
  const { discountFor, isError: discountError } = useKitQuantityDiscount(kitState.kitType);
  const discount =
    pricesKnown && pricing.personalizationPriced
      ? discountFor(kitQuantity, pricing.subtotal)
      : null;
  const finalTotal = discount?.total ?? pricing.total;
  const finalUnitPrice = discount ? finalTotal / (kitQuantity || 1) : pricing.unitPrice;

  return {
    pricesKnown,
    pricing,
    discount,
    discountFor,
    discountError,
    finalTotal,
    finalUnitPrice,
  };
}
