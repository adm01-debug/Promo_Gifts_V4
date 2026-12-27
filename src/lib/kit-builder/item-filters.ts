/**
 * Filtros e ordenação do catálogo de itens do Kit Maker.
 */
import type { CompatibilityResult, ItemFilters, KitItem } from './types';

export function filterAndSortKitItems<
  T extends KitItem & { compatibility: CompatibilityResult | null },
>(catalog: T[], filters: ItemFilters): T[] {
  const category = filters.category?.toLowerCase();
  const material = filters.material?.toLocaleLowerCase('pt-BR');
  const { maxPrice, maxVolume, minPrice, sort } = filters;

  const matches = catalog.filter(
    (item) =>
      (!filters.onlyFitting || item.compatibility?.fits !== false) &&
      (!filters.onlyPersonalizable || item.allowsPersonalization === true) &&
      (!filters.onlyMeasured || item.dimensionsKnown !== false) &&
      (!maxVolume || item.volume <= maxVolume) &&
      (!category || Boolean(item.category?.toLowerCase().includes(category))) &&
      (!material || Boolean(item.material?.toLocaleLowerCase('pt-BR').includes(material))) &&
      (minPrice === undefined || !Number.isFinite(minPrice) || item.price >= minPrice) &&
      (maxPrice === undefined || !Number.isFinite(maxPrice) || item.price <= maxPrice),
  );

  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id);
  if (sort === 'name') matches.sort(byName);
  if (sort === 'price-asc') matches.sort((a, b) => a.price - b.price || byName(a, b));
  if (sort === 'price-desc') matches.sort((a, b) => b.price - a.price || byName(a, b));

  // Sem estoque desce para o fim, nunca some; estoque desconhecido não é zero.
  return [
    ...matches.filter((item) => item.stock !== 0),
    ...matches.filter((item) => item.stock === 0),
  ];
}
