/** Desconto por quantidade no card de preço do kit. Sem faixa válida, não mostra nada. */
import { useKitQuantityDiscount } from '@/hooks/kit-builder/useKitQuantityDiscount';
import { formatCurrency } from '@/lib/kit-builder/price-calculator';
import type { KitType } from '@/lib/kit-builder/types';

interface KitDiscountLineProps {
  kitType: KitType;
  kitQuantity: number;
  subtotal: number;
}

export function KitDiscountLine({ kitType, kitQuantity, subtotal }: KitDiscountLineProps) {
  const { discountFor, isError } = useKitQuantityDiscount(kitType);
  const discount = discountFor(kitQuantity, subtotal);

  if (isError) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        Não foi possível conferir o desconto por quantidade.
      </p>
    );
  }
  if (!discount) return null;

  return (
    <div className="space-y-0.5 text-xs" data-testid="kit-discount-line">
      {discount.percent > 0 && (
        <>
          <div className="flex items-baseline justify-between text-success">
            <span>Desconto por quantidade ({discount.percent}%)</span>
            <span className="tabular-nums">- {formatCurrency(discount.amount)}</span>
          </div>
          <div className="flex items-baseline justify-between font-semibold">
            <span>Total com desconto</span>
            <span className="tabular-nums">{formatCurrency(discount.total)}</span>
          </div>
        </>
      )}
      {discount.limitedBySeller && (
        <p className="text-muted-foreground">
          A faixa dá {discount.tierPercent}%; o seu limite de desconto permite {discount.percent}%.
        </p>
      )}
    </div>
  );
}
