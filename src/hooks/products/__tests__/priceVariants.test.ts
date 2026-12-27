import { describe, expect, it } from 'vitest';
import { statsFromList } from '../noveltyListStats';
import { dedupePriceVariants } from '../priceVariants';
import { toNovelty } from '../useNovelties.helpers';

const row = (
  id: string,
  sku: string,
  price: number,
  extra: Partial<{ name: string; s: string }> = {},
) => ({
  product_id: id,
  product_sku: sku,
  product_name: extra.name ?? 'Caneta',
  supplier_id: extra.s ?? 's1',
  base_price: price,
});

describe('dedupePriceVariants', () => {
  it('mostra uma vez o par SKU e SKU-900, ficando o de menor preço', () => {
    const out = dedupePriceVariants([
      row('a', '100', 10),
      row('b', '200', 3),
      row('c', '100-900', 8),
    ]);
    expect(out.map((r) => r.product_id)).toEqual(['b', 'c']);
  });

  it('não junta quando muda o nome ou o fornecedor, nem um -900 sozinho', () => {
    const rows = [
      row('a', '100', 10),
      row('b', '100-900', 8, { name: 'Outra' }),
      row('c', '100-900', 8, { s: 's2' }),
      row('d', '300-900', 8),
    ];
    expect(dedupePriceVariants(rows)).toEqual(rows);
  });
});

describe('statsFromList', () => {
  it('conta a lista já sem repetidos', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    const item = (detected: string, days: number) => ({
      ...toNovelty({
        id: detected,
        name: 'n',
        sku: 's',
        primary_image_url: null,
        sale_price: 1,
        category_id: null,
        supplier_id: null,
        created_at: detected,
        stock_quantity: 1,
        min_quantity: 1,
        novelty_detected_at: detected,
      }),
      days_remaining: days,
    });
    const list = [item('2026-12-27T08:00:00Z', 29), item('2026-12-16T08:00:00Z', 3)];

    expect(statsFromList(list, 20, now)).toMatchObject({
      totalNovelties: 2,
      expiringSoon: 1,
      noveltyRate: 10,
      arrivedToday: 1,
      arrivedThisWeek: 1,
      arrivedLast15Days: 2,
    });
    expect(statsFromList([], 20, now)).toEqual({});
  });
});
