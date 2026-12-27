import { describe, expect, it } from 'vitest';
import { transformToKitItem } from '@/hooks/kit-builder/useKitBuilderTransformers';
import { mmToCm } from '@/lib/kit-builder/types';
import { parseDimensionsString } from '@/lib/kit-builder/volume-calculator';
import type { ExternalProductForKit } from '@/lib/kit-builder/types';

const product = (extra: Partial<ExternalProductForKit>): ExternalProductForKit => ({
  id: 'p1',
  name: 'Squeeze',
  sku: 'SQ-1',
  sale_price: 20,
  image_url: null,
  primary_image_url: null,
  ...extra,
});

describe('unidades e medidas do kit', () => {
  it.each([
    [125, 12.5],
    [10.05, 1.01],
    [0, null],
    [-3, null],
    [null, null],
  ])('%s mm vira %s cm', (mm, cm) => {
    expect(mmToCm(mm)).toBe(cm);
  });

  it.each([
    ['70x250x70mm', { width: 7, height: 25, depth: 7 }],
    ['7 x 25 x 7 cm', { width: 7, height: 25, depth: 7 }],
    ['7x25x7 cm 750ml', { width: 7, height: 25, depth: 7 }],
    ['750 ml', null],
  ])('lê "%s"', (text, expected) => {
    expect(parseDimensionsString(text)).toEqual(expected);
  });

  it('não usa a capacidade em ml como altura', () => {
    const item = transformToKitItem(
      product({ capacity_ml: 500, height_cm: 500, width_cm: 7, length_cm: 7 }),
    );

    expect(item?.dimensionsKnown).toBe(false);
    expect(item?.height).not.toBe(500);
  });

  it('mantém a medida que só coincide em recipiente pequeno ou difere da capacidade', () => {
    const item = transformToKitItem(
      product({ capacity_ml: 500, height_cm: 25, width_cm: 7, length_cm: 7 }),
    );

    expect(item).toMatchObject({ dimensionsKnown: true, height: 25 });
  });
});
