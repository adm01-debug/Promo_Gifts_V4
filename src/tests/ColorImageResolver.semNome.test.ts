import { describe, expect, it } from 'vitest';
import type { Product } from '@/types/product-catalog';
import { getActiveColorName, resolveColorImage } from '@/utils/color-image-resolver';

describe('resolvedores de cor com dado incompleto', () => {
  const product = {
    colors: [{ hex: '#000' }, { name: 'Azul', group: 'azul', images: ['azul.jpg'] }],
  } as unknown as Product;
  const filtro = { groups: ['azul'], variations: ['azul-royal'] };

  it('cor sem nome nem grupo não derruba nem casa com tudo', () => {
    expect(() => resolveColorImage(product, filtro)).not.toThrow();
    expect(getActiveColorName(product, filtro)).toBe('Azul');
  });
});
