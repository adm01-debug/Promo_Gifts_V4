import { describe, expect, it } from 'vitest';
import { mergeAllowedVariants, withAllowedVariants } from '../allowed-variants';

describe('variantes permitidas da composição', () => {
  it('une as listas do mesmo produto em composições diferentes, sem repetir', () => {
    const mapa = mergeAllowedVariants([
      { component_product_id: 'p1', allowed_variant_ids: ['v1', 'v2'] },
      { component_product_id: 'p1', allowed_variant_ids: ['v2', 'v3'] },
      { component_product_id: 'p2', allowed_variant_ids: ['v9'] },
    ]);
    expect(mapa.p1).toEqual(['v1', 'v2', 'v3']);
    expect(mapa.p2).toEqual(['v9']);
  });

  it('ignora componente sem produto, lista nula e valores que não são texto', () => {
    const mapa = mergeAllowedVariants([
      { component_product_id: null, allowed_variant_ids: ['v1'] },
      { component_product_id: 'p1', allowed_variant_ids: null },
      { component_product_id: 'p2', allowed_variant_ids: 'v3' },
      { component_product_id: 'p3', allowed_variant_ids: [1, 'v4'] },
    ]);
    expect(mapa).toEqual({ p3: ['v4'] });
  });

  it('aplica a lista ao item e não deixa o produto trocar por ele mesmo', () => {
    const item = { id: 'p1', name: 'Caneca' };
    expect(withAllowedVariants(item, ['p1', 'v1', 'v1'])).toEqual({
      ...item,
      allowedVariantIds: ['v1'],
    });
  });

  it('sem variantes permitidas o item fica intacto', () => {
    const item = { id: 'p1', name: 'Caneca' };
    expect(withAllowedVariants(item, undefined)).toBe(item);
    expect(withAllowedVariants(item, [])).toBe(item);
    expect(withAllowedVariants(item, ['p1'])).toBe(item);
  });
});
