/**
 * A sugest?o da IA escolhia itens apenas por pre?o e dimens?o: um produto com
 * estoque zero podia virar a base do kit e o vendedor s? descobria na revis?o.
 * `stock === null` continua eleg?vel porque desconhecido n?o ? zero.
 * `anexo-a-pendentes-p0-p1.md` bloco kit-maker, linha 38.
 */
import { describe, expect, it } from 'vitest';

import { resolveKitAICompositions } from '@/lib/kit-builder/ai-composition';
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
    internal_width_cm: 40,
    internal_height_cm: 30,
    internal_length_cm: 50,
    product_type: 'packaging',
    box_weight_kg: 20,
    ...overrides,
  })!;
}

function item(overrides: Partial<KitItem> & Pick<KitItem, 'id'>): KitItem {
  return {
    name: 'Caneca personalizada',
    sku: `SKU-${overrides.id}`,
    imageUrl: null,
    price: 10,
    width: 10,
    height: 10,
    depth: 10,
    volume: 1000,
    quantity: 1,
    ...overrides,
  } as KitItem;
}

const brief = {
  kit_type: 'corporativo',
  box_keywords: [],
  item_keywords: ['caneca'],
  target_price_brl: { min: 0, max: 1000 },
  narrative: 'kit de canecas',
} as const;

const boxes = [box('grande')];

describe('resolveKitAICompositions - estoque', () => {
  it('n?o sugere produto sem saldo mesmo sendo o mais barato', () => {
    const composition = resolveKitAICompositions(
      brief,
      [item({ id: 'sem-estoque', stock: 0, price: 5 }), item({ id: 'com-estoque', stock: 50 })],
      boxes,
    );

    expect(composition.length).toBeGreaterThan(0);
    const ids = composition.flatMap((alternative) => alternative.items.map((line) => line.id));
    expect(ids).toContain('com-estoque');
    expect(ids).not.toContain('sem-estoque');
  });

  it('mant?m produto com estoque desconhecido', () => {
    const composition = resolveKitAICompositions(
      brief,
      [item({ id: 'estoque-incerto', stock: null })],
      boxes,
    );

    const ids = composition.flatMap((alternative) => alternative.items.map((line) => line.id));
    expect(ids).toContain('estoque-incerto');
  });
});
