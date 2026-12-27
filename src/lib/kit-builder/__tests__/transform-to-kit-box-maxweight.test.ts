/**
 * `products.box_weight_kg` é o peso da embalagem vazia, não a carga que ela
 * suporta: não pode virar `maxWeight` nem aprovar/reprovar kit.
 */
import { describe, expect, it } from 'vitest';

import { transformToKitBox } from '@/hooks/kit-builder/useKitBuilderTransformers';
import { toSavedKitSnapshot } from '@/lib/kit-builder/snapshot/read-draft';
import type { ExternalProductForKit } from '@/lib/kit-builder';

function packagingBox(overrides: Partial<ExternalProductForKit> = {}): ExternalProductForKit {
  return {
    id: 'box-1',
    name: 'Caixa em cartao',
    sku: 'CAIXA-1',
    sale_price: 12.5,
    image_url: null,
    primary_image_url: null,
    internal_width_cm: 30,
    internal_height_cm: 20,
    internal_length_cm: 40,
    product_type: 'packaging',
    box_weight_kg: 12.5,
    ...overrides,
  };
}

describe('transformToKitBox sem carga útil inventada', () => {
  it('não usa o peso da embalagem como carga máxima', () => {
    expect(transformToKitBox(packagingBox())?.maxWeight).toBeUndefined();
  });

  it('descarta o limite antigo de um rascunho salvo', () => {
    const box = transformToKitBox(packagingBox());
    const snapshot = toSavedKitSnapshot({
      box_data: { ...box, maxWeight: 12500 },
      color: null,
      description: null,
      icon: null,
      is_favorite: false,
      items_data: [],
      kit_quantity: 1,
      kit_type: 'montado',
      name: 'Kit antigo',
      personalization_data: {},
      tag: null,
    });
    expect(snapshot?.box?.id).toBe('box-1');
    expect(snapshot?.box).not.toHaveProperty('maxWeight');
  });
});
