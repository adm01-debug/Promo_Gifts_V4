import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useQuoteBuilderCalcs } from '../useQuoteBuilderCalcs';
import type { QuoteItem } from '../quoteTypes';

function makeItem(overrides: Partial<QuoteItem> = {}): QuoteItem {
  return {
    id: 'i1',
    product_name: 'Caneca',
    quantity: 10,
    unit_price: 10,
    subtotal: 100,
    ...overrides,
  } as QuoteItem;
}

describe('useQuoteBuilderCalcs', () => {
  it('calcula o total do item a partir de quantidade e preco', () => {
    const { result } = renderHook(() =>
      useQuoteBuilderCalcs({
        items: [makeItem()],
        realSubtotal: 100,
        subtotal: 100,
        discountAmount: 0,
      }),
    );
    expect(result.current.calculateItemTotal(makeItem())).toBe(100);
  });

  it('percentual de desconto real usa o subtotal sem markup', () => {
    const { result } = renderHook(() =>
      useQuoteBuilderCalcs({
        items: [makeItem()],
        realSubtotal: 100,
        subtotal: 110,
        discountAmount: 11,
      }),
    );
    expect(result.current.realDiscountPercent).toBeCloseTo(1, 6);
  });

  it('margem real não é calculada com item sem custo conhecido', () => {
    const { result } = renderHook(() =>
      useQuoteBuilderCalcs({
        items: [makeItem({ product_cost: 5 }), makeItem({ id: 'i2', product_cost: null })],
        realSubtotal: 200,
        subtotal: 200,
        discountAmount: 0,
      }),
    );
    expect(result.current.currentMarginPercent).toBeNull();
  });

  it('margem real desconta embalagem por unidade', () => {
    const { result } = renderHook(() =>
      useQuoteBuilderCalcs({
        items: [makeItem({ product_cost: 5, selected_packaging_unit_cost: 1 })],
        realSubtotal: 100,
        subtotal: 100,
        discountAmount: 0,
      }),
    );
    // receita 100, custo 50 + 10 = 60 -> margem 40%
    expect(result.current.currentMarginPercent).toBeCloseTo(40, 6);
  });
});
