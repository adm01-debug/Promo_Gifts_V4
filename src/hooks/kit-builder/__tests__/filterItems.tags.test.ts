import { describe, expect, it } from 'vitest';
import type { KitItem } from '@/lib/kit-builder';
import { filterItems, KIT_ITEM_SELECT } from '../useKitBuilderQueries';
import { transformToKitItem } from '../useKitBuilderTransformers';

const item = (over: Partial<KitItem>): KitItem => ({
  id: 'p-1',
  name: 'Conjunto Alfa',
  sku: 'ALF-1',
  imageUrl: null,
  price: 10,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 1,
  ...over,
});

describe('busca de itens do kit por etiqueta', () => {
  it('acha pela etiqueta, sem acento', () => {
    const items = [item({ tags: ['chá', 'bambu'] }), item({ id: 'p-2', tags: ['caneca'] })];
    expect(filterItems(items, 'cha').map((i) => i.id)).toEqual(['p-1']);
  });

  it('o catálogo pede a coluna e o item a leva', () => {
    expect(KIT_ITEM_SELECT).toContain('tags');
    const kitItem = transformToKitItem({
      id: 'p-3',
      name: 'Garrafa',
      sku: 'GAR-1',
      sale_price: 12,
      image_url: null,
      primary_image_url: null,
      tags: ['térmica'],
    });
    expect(kitItem?.tags).toEqual(['térmica']);
  });
});
