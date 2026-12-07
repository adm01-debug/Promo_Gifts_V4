import { describe, it, expect } from 'vitest';
import type { KitItem, KitPersonalization } from '@/lib/kit-builder/types';
import {
  replaceKitItemLine,
  carryPersonalizationToReplacement,
} from '@/lib/kit-builder/replace-item';

function item(overrides: Partial<KitItem> & Pick<KitItem, 'id'>): KitItem {
  return {
    name: 'Produto',
    sku: 'SKU',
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

const emptyPersonalization: KitPersonalization = { box: {}, items: {} };

describe('replaceKitItemLine', () => {
  it('preserva a quantidade da linha substituída', () => {
    const items = [item({ id: 'old', quantity: 10 }), item({ id: 'keep', quantity: 2 })];

    const next = replaceKitItemLine(items, 'old:base', item({ id: 'new' }));

    expect(next).toHaveLength(2);
    expect(next[0].id).toBe('new');
    expect(next[0].quantity).toBe(10);
    expect(next[1].id).toBe('keep');
  });

  it('mantém a posição da linha no kit', () => {
    const items = [item({ id: 'a' }), item({ id: 'old', quantity: 3 }), item({ id: 'c' })];

    const next = replaceKitItemLine(items, 'old:base', item({ id: 'new' }));

    expect(next.map((i) => i.id)).toEqual(['a', 'new', 'c']);
  });

  it('devolve a lista intacta quando a linha de origem não existe mais', () => {
    const items = [item({ id: 'a' })];

    expect(replaceKitItemLine(items, 'inexistente:base', item({ id: 'new' }))).toBe(items);
  });
});

describe('carryPersonalizationToReplacement', () => {
  it('leva a arte configurada para a chave da nova linha', () => {
    const personalization: KitPersonalization = {
      box: {},
      items: {
        'old:base': {
          enabled: true,
          techniqueId: 'tec-1',
          colors: 2,
          width: 5,
          height: 5,
          artworkUrl: 'https://exemplo/arte.png',
        },
      },
    };

    const next = carryPersonalizationToReplacement(
      personalization,
      'old:base',
      item({ id: 'new' }),
    );

    expect(next.items['old:base']).toBeUndefined();
    expect(next.items['new:base']).toMatchObject({
      enabled: true,
      techniqueId: 'tec-1',
      colors: 2,
      artworkUrl: 'https://exemplo/arte.png',
    });
  });

  it('não inventa personalização quando a linha de origem não tinha nenhuma', () => {
    const next = carryPersonalizationToReplacement(
      emptyPersonalization,
      'old:base',
      item({ id: 'new' }),
    );

    expect(next).toBe(emptyPersonalization);
  });
});