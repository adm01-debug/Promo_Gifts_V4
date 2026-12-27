/**
 * Caixa sem estoque desce na recomendação, mas nunca some da lista (regra R5b).
 */
import { describe, expect, it } from 'vitest';

import { isBoxOutOfStock, rankBoxesForItems } from '@/lib/kit-builder/box-recommendations';
import { transformToKitBox } from '@/hooks/kit-builder/useKitBuilderTransformers';
import type { ExternalProductForKit, KitItem } from '@/lib/kit-builder';

function box(id: string, overrides: Partial<ExternalProductForKit> = {}) {
  return transformToKitBox({
    id,
    name: `Caixa ${id}`,
    sku: `CAIXA-${id}`,
    sale_price: 10,
    image_url: null,
    primary_image_url: null,
    internal_width_cm: 30,
    internal_height_cm: 20,
    internal_length_cm: 40,
    product_type: 'packaging',
    ...overrides,
  })!;
}

const item: KitItem = {
  id: 'p',
  name: 'Caneca',
  sku: 'SKU',
  imageUrl: null,
  price: 10,
  width: 8,
  height: 8,
  depth: 8,
  volume: 512,
  quantity: 1,
  weight: 300,
};

describe('estoque da caixa no ranking', () => {
  it('a caixa zerada vai para baixo mesmo sendo a mais barata, sem sumir', () => {
    const ranked = rankBoxesForItems(
      [box('zerada', { sale_price: 1, stock_quantity: 0 }), box('com', { stock_quantity: 40 })],
      [item],
    );

    expect(ranked.map((r) => r.box.id)).toEqual(['com', 'zerada']);
  });

  it('estoque desconhecido não rebaixa', () => {
    const ranked = rankBoxesForItems(
      [box('cara', { sale_price: 20, stock_quantity: 40 }), box('sem-dado', { sale_price: 5 })],
      [item],
    );

    expect(ranked.map((r) => r.box.id)).toEqual(['sem-dado', 'cara']);
    expect(isBoxOutOfStock(ranked[0]!.box)).toBe(false);
  });

  it('caixa em que o item não cabe continua abaixo da que cabe sem estoque', () => {
    const ranked = rankBoxesForItems(
      [
        box('pequena', {
          internal_width_cm: 2,
          internal_height_cm: 2,
          internal_length_cm: 2,
          stock_quantity: 40,
        }),
        box('zerada', { stock_quantity: 0 }),
      ],
      [item],
    );

    expect(ranked.map((r) => r.box.id)).toEqual(['zerada', 'pequena']);
  });
});
