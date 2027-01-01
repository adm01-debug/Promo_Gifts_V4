import { useCallback, useMemo } from 'react';
import * as QuoteCalc from '@/logic/quotes/calculations';
import { formatCurrency as fmtCurrency } from '@/lib/format';
import type { QuoteItem } from '@/hooks/quotes';

interface EntradaIndicadores {
  items: QuoteItem[];
  realSubtotal: number;
  subtotal: number;
  discountAmount: number;
}

/**
 * Cálculos de apresentação do builder de orçamento: formatação de moeda,
 * totais por item e os indicadores de desconto e margem real. Extraído de
 * useQuoteBuilderState sem mudança de comportamento (o arquivo passava do
 * limite de tamanho).
 */
export function useQuoteBuilderCalcs({
  items,
  realSubtotal,
  subtotal,
  discountAmount,
}: EntradaIndicadores) {
  const formatCurrency = useCallback((value: number) => {
    return fmtCurrency(value);
  }, []);

  const calculateItemPersonalizationTotal = useCallback((item: QuoteItem) => {
    return QuoteCalc.calculateItemPersonalizationTotal(item);
  }, []);

  const calculateItemTotal = useCallback((item: QuoteItem) => {
    return QuoteCalc.calculateItemTotal({
      quantity: item.quantity,
      unitPrice: item.unit_price,
      personalizations: item.personalizations,
      discountAmount: item.discount_amount,
      discountPercentage: item.discount_percentage,
    });
  }, []);

  const realDiscountPercent = useMemo(
    () => QuoteCalc.calculateRealDiscountPercent(realSubtotal, subtotal, discountAmount),
    [realSubtotal, subtotal, discountAmount],
  );

  const currentMarginPercent = useMemo(
    () =>
      QuoteCalc.calculateRealMarginPercent(
        items.map((item) => ({
          quantity: item.quantity,
          revenue: item.quantity * item.unit_price,
          productCost: item.product_cost,
          personalizationCost: item.personalization_cost,
          packagingCost: item.selected_packaging_unit_cost
            ? item.selected_packaging_unit_cost * item.quantity
            : 0,
        })),
      ),
    [items],
  );

  return {
    formatCurrency,
    calculateItemPersonalizationTotal,
    calculateItemTotal,
    realDiscountPercent,
    currentMarginPercent,
  };
}
