import { useCallback, useMemo } from 'react';
import * as QuoteCalc from '@/logic/quotes/calculations';
import { formatCurrency as fmtCurrency } from '@/lib/format';
import type { QuoteItem } from '@/hooks/quotes';
import { calculateItemDiscount } from './quoteHelpers';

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
    () => {
      // A base do limite é o valor antes de qualquer desconto, inclusive o da linha.
      const lineDiscount = items.reduce(
        (sum, item) =>
          sum +
          calculateItemDiscount(
            item,
            item.quantity * item.unit_price +
              QuoteCalc.calculateItemPersonalizationTotal(item),
          ),
        0,
      );
      return QuoteCalc.calculateRealDiscountPercent(
        QuoteCalc.round2(realSubtotal + lineDiscount),
        subtotal,
        discountAmount,
      );
    },
    [items, realSubtotal, subtotal, discountAmount],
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
