import { describe, it, expect } from 'vitest';
import type { KitBox, KitItem, KitPersonalization } from '@/lib/kit-builder/types';
import {
  checkKitItemReplacement,
  replaceKitItemLine,
  carryPersonalizationToReplacement,
  summarizeReplacementPrice,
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

describe('carryPersonalizationToReplacement: compatibilidade do substituto', () => {
  const withArt: KitPersonalization = {
    box: {},
    items: {
      'old:base': {
        enabled: true,
        techniqueId: 'tec-1',
        artworkUrl: 'https://exemplo/arte.png',
        generatedMockupUrl: 'https://exemplo/mockup-antigo.png',
      },
    },
  };

  it('descarta a configuração quando o substituto não aceita personalização', () => {
    const next = carryPersonalizationToReplacement(
      withArt,
      'old:base',
      item({ id: 'new', allowsPersonalization: false }),
    );

    expect(next.items).toEqual({});
  });

  it('não leva o mockup gerado para o produto antigo', () => {
    const next = carryPersonalizationToReplacement(withArt, 'old:base', item({ id: 'new' }));

    expect(next.items['new:base'].artworkUrl).toBe('https://exemplo/arte.png');
    expect(next.items['new:base'].generatedMockupUrl).toBeUndefined();
  });
});

describe('summarizeReplacementPrice', () => {
  it('mostra a variação da linha inteira, na quantidade preservada', () => {
    const summary = summarizeReplacementPrice(
      item({ id: 'old', quantity: 10, price: 10 }),
      item({ id: 'new', price: 12.5 }),
    );
    expect(summary).not.toBeNull();
    expect(summary?.quantity).toBe(10);
    expect(summary?.previousUnitPrice).toBe(10);
    expect(summary?.nextUnitPrice).toBe(12.5);
    expect(summary?.deltaTotal).toBe(25);
  });

  it('devolve variação negativa quando o substituto é mais barato', () => {
    const summary = summarizeReplacementPrice(
      item({ id: 'old', quantity: 3, price: 20 }),
      item({ id: 'new', price: 15 }),
    );
    expect(summary?.deltaTotal).toBe(-15);
  });

  it('não anuncia variação quando algum preço é desconhecido', () => {
    expect(
      summarizeReplacementPrice(
        item({ id: 'old', price: 10, priceKnown: false }),
        item({ id: 'new', price: 12 }),
      ),
    ).toBeNull();
    expect(
      summarizeReplacementPrice(
        item({ id: 'old', price: 10 }),
        item({ id: 'new', price: 12, priceKnown: false }),
      ),
    ).toBeNull();
    expect(summarizeReplacementPrice(undefined, item({ id: 'new', price: 12 }))).toBeNull();
  });
});

describe('checkKitItemReplacement', () => {
  const box = {
    id: 'b',
    name: 'Caixa',
    internalVolume: 100000,
    internalWidth: 50,
    internalHeight: 50,
    internalDepth: 40,
    dimensionsKnown: true,
  } as unknown as KitBox;

  it('recusa quando a linha de origem não está mais no kit', () => {
    const result = checkKitItemReplacement(
      [item({ id: 'a' })],
      null,
      'x:base',
      item({ id: 'new' }),
    );

    expect(result.fits).toBe(false);
  });

  it('aceita sem caixa escolhida', () => {
    const result = checkKitItemReplacement(
      [item({ id: 'old' })],
      null,
      'old:base',
      item({ id: 'new' }),
    );

    expect(result.fits).toBe(true);
  });

  it('valida o volume do substituto com a quantidade da linha de origem', () => {
    const old = item({ id: 'old', quantity: 10, volume: 100, width: 5, height: 5, depth: 4 });
    const big = item({ id: 'new', volume: 20000 });

    expect(checkKitItemReplacement([old], box, 'old:base', big).fits).toBe(false);
    expect(
      checkKitItemReplacement(
        [old],
        box,
        'old:base',
        item({ id: 'new', volume: 100, width: 5, height: 5, depth: 4 }),
      ).fits,
    ).toBe(true);
  });
});
