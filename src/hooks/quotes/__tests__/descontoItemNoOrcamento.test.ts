/**
 * Desconto do item no total do orcamento (recado 10038):
 *  - discount_amount no item baixa a linha E o total do orcamento;
 *  - discount_percentage no item incide sobre o valor da linha;
 *  - percentual tem precedencia sobre valor (mesma regra do desconto do cabecalho);
 *  - desconto maior que a linha para no valor da linha (nunca negativo);
 *  - subtotal do item no payload ja vem descontado (o banco refaz a mesma conta);
 *  - total do orcamento e sempre a soma das linhas, nunca um bruto a parte.
 * Espelha a regra de fn_quote_items_calc_subtotal / fn_quotes_recalc_subtotal_from_items.
 */
import { describe, it, expect } from 'vitest';
import {
  buildItemsInsertPayload,
  calculateItemDiscount,
  calculateMarkedSubtotal,
  calculateQuoteTotals,
} from '../quoteHelpers';
import {
  calculateItemTotal,
  calculateSubtotal,
} from '@/logic/quotes/calculations';
import type { QuoteItem } from '../quoteTypes';

const item = (overrides: Partial<QuoteItem> = {}): QuoteItem =>
  ({
    id: 'i-1',
    product_id: 'p-1',
    product_name: 'Caneca',
    product_sku: 'SKU-1',
    product_image_url: null,
    quantity: 10,
    unit_price: 10,
    color_name: 'Azul',
    color_hex: '#0000ff',
    personalizations: [],
    discount_percentage: 0,
    discount_amount: 0,
    ...overrides,
  }) as unknown as QuoteItem;

describe('desconto do item no orcamento', () => {
  it('discount_amount baixa a linha e o total do orcamento (sem markup)', () => {
    const q = { negotiation_markup_percent: 0 };
    const t = calculateQuoteTotals(q, [item({ discount_amount: 10 })]);
    expect(t.realSubtotal).toBe(90);
    expect(t.subtotal).toBe(90);
    expect(t.total).toBe(90);
  });

  it('discount_percentage no item incide sobre o valor da linha', () => {
    const t = calculateQuoteTotals({ negotiation_markup_percent: 0 }, [
      item({ discount_percentage: 10 }),
    ]);
    expect(t.realSubtotal).toBe(90);
    expect(t.total).toBe(90);
  });

  it('percentual tem precedencia sobre valor no item', () => {
    const t = calculateQuoteTotals({ negotiation_markup_percent: 0 }, [
      item({ discount_percentage: 10, discount_amount: 500 }),
    ]);
    expect(t.realSubtotal).toBe(90);
  });

  it('desconto maior que a linha para no valor da linha (nunca negativo)', () => {
    const t = calculateQuoteTotals({ negotiation_markup_percent: 0 }, [
      item({ discount_amount: 9999 }),
    ]);
    expect(t.total).toBe(0);
  });

  it('desconto do item convive com markup: percentual incide sobre a linha ja com markup', () => {
    // 10 x 10 = 100; markup 10% -> 110; 10% do item -> 99
    const t = calculateQuoteTotals({ negotiation_markup_percent: 10 }, [
      item({ discount_percentage: 10 }),
    ]);
    expect(t.subtotal).toBe(99);
    expect(t.total).toBe(99);
  });

  it('total e sempre a soma das linhas (duas linhas, uma com desconto)', () => {
    const itens = [
      item({ id: 'a', quantity: 2, unit_price: 25, discount_amount: 5 }), // 45
      item({ id: 'b', quantity: 1, unit_price: 30, discount_percentage: 10 }), // 27
    ];
    const t = calculateQuoteTotals({ negotiation_markup_percent: 0 }, itens);
    expect(t.subtotal).toBe(72);
    expect(t.total).toBe(72);
    // A soma pelo calculo puro tem de bater com a do total (mesma regra).
    expect(
      calculateSubtotal(
        itens.map((i) => ({
          quantity: i.quantity,
          unitPrice: i.unit_price,
          personalizations: i.personalizations,
          discountAmount: i.discount_amount,
          discountPercentage: i.discount_percentage,
        })),
      ),
    ).toBe(72);
    expect(calculateItemTotal({ quantity: 2, unitPrice: 25, discountAmount: 5 })).toBe(45);
  });

  it('calculateMarkedSubtotal desconta o item (mesmo numero do subtotal)', () => {
    // desconto em valor é nominal: 100 + 10% = 110, menos os R\$ 10 do item = 100
    expect(calculateMarkedSubtotal([item({ discount_amount: 10 })], 10)).toBe(100);
    // já o percentual acompanha o valor com markup: 110 - 10% = 99
    expect(calculateMarkedSubtotal([item({ discount_percentage: 10 })], 10)).toBe(99);
  });

  it('subtotal do payload ja vem descontado (valor e percentual)', () => {
    const [a] = buildItemsInsertPayload([item({ discount_amount: 10 })], 'q');
    expect(a.subtotal).toBe(90);
    const [b] = buildItemsInsertPayload([item({ discount_percentage: 10 })], 'q');
    expect(b.subtotal).toBe(90);
  });

  it('subtotal do payload considera personalizacao antes do desconto', () => {
    // 1 x 100 + 20 = 120; 10% -> 12; subtotal 108
    const [row] = buildItemsInsertPayload(
      [
        item({
          quantity: 1,
          unit_price: 100,
          personalization_cost: 20,
          personalizations: [{ total_cost: 20 }],
          discount_percentage: 10,
        }),
      ],
      'q',
    );
    expect(row.subtotal).toBe(108);
  });

  it('calculateItemDiscount zera desconto nulo/negativo', () => {
    expect(calculateItemDiscount(item({ discount_amount: -5 }), 100)).toBe(0);
    expect(calculateItemDiscount(item({ discount_percentage: -1 }), 100)).toBe(0);
  });
});