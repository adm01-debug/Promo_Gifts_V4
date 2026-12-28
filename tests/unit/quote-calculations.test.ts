/**
 * Itens do orçamento na gravação: quantidade inválida não vira linha e o total de
 * cada linha inclui a gravação. Cálculo do orçamento: ver
 * src/logic/quotes/calculations.test.ts e quoteHelpers.validation.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { buildItemsInsertPayload, filterPersistableQuoteItems } from '@/hooks/quotes/quoteHelpers';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

const item = (overrides: Partial<QuoteItem>): QuoteItem => ({
  product_id: 'p1',
  product_name: 'Caneta',
  color_name: 'Azul',
  quantity: 1,
  unit_price: 10,
  ...overrides,
});

describe('itens gravados no orçamento', () => {
  it('descarta quantidade zero ou negativa e reordena o que sobra', () => {
    const items = [
      item({ product_id: 'zero', quantity: 0 }),
      item({ product_id: 'ok-1', quantity: 2 }),
      item({ product_id: 'negativa', quantity: -3 }),
      item({ product_id: 'ok-2', quantity: 1 }),
    ];
    expect(filterPersistableQuoteItems(items).map((i) => i.product_id)).toEqual(['ok-1', 'ok-2']);
    expect(
      buildItemsInsertPayload(items, 'q1').map((row) => [row.product_id, row.sort_order]),
    ).toEqual([
      ['ok-1', 0],
      ['ok-2', 1],
    ]);
  });

  it('soma a gravação no total da linha, arredondando ao centavo', () => {
    const [row] = buildItemsInsertPayload(
      [
        item({
          quantity: 3,
          unit_price: 3.33,
          personalizations: [
            { technique_id: 't1', total_cost: 0.111 },
            { technique_id: 't2', total_cost: 1 },
          ],
        }),
      ],
      'q1',
    );
    expect(row).toMatchObject({ subtotal: 11.1, personalization_cost: 1.11, unit_price: 3.33 });
  });

  it('só reaproveita o id da linha quando pedido', () => {
    const items = [item({ id: 'linha-1' })];
    expect(buildItemsInsertPayload(items, 'q1')[0]).not.toHaveProperty('id');
    expect(buildItemsInsertPayload(items, 'q1', { includeIdentity: true })[0]).toHaveProperty(
      'id',
      'linha-1',
    );
  });
});
