import { describe, expect, it } from 'vitest';
import { filterAndSortKitItems } from '../item-filters';
import type { CompatibilityResult, KitItem } from '../types';

type CatalogItem = KitItem & { compatibility: CompatibilityResult | null };

const item = (id: string, patch: Partial<CatalogItem> = {}): CatalogItem => ({
  id,
  name: `Item ${id}`,
  sku: id,
  imageUrl: null,
  price: 10,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 1,
  compatibility: null,
  ...patch,
});

const ids = (list: CatalogItem[]) => list.map((entry) => entry.id);

describe('filterAndSortKitItems', () => {
  it('desce quem está sem estoque sem retirar ninguém nem punir estoque desconhecido', () => {
    const catalog = [
      item('zerado', { stock: 0, price: 1 }),
      item('desconhecido', { stock: null, price: 3 }),
      item('disponivel', { stock: 5, price: 2 }),
    ];

    expect(ids(filterAndSortKitItems(catalog, {}))).toEqual([
      'desconhecido',
      'disponivel',
      'zerado',
    ]);
    expect(ids(filterAndSortKitItems(catalog, { sort: 'price-asc' }))).toEqual([
      'disponivel',
      'desconhecido',
      'zerado',
    ]);
  });

  it('filtra personalizáveis e medidas conhecidas', () => {
    const catalog = [
      item('a', { allowsPersonalization: true, dimensionsKnown: false }),
      item('b', { allowsPersonalization: true, dimensionsKnown: true }),
      item('c', { allowsPersonalization: false, dimensionsKnown: true }),
    ];

    expect(ids(filterAndSortKitItems(catalog, { onlyPersonalizable: true }))).toEqual(['a', 'b']);
    expect(
      ids(filterAndSortKitItems(catalog, { onlyMeasured: true, onlyPersonalizable: true })),
    ).toEqual(['b']);
  });

  it('aceita preço máximo zero em vez de ignorar o filtro', () => {
    expect(filterAndSortKitItems([item('a')], { maxPrice: 0 })).toEqual([]);
  });
});
