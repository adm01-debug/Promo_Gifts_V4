/**
 * Kit salvo antes da marca `dimensionsKnown` pode trazer medida estimada. Com o
 * catálogo carregado, a linha sem marca adota a medida (e a marca) atual.
 * Produto que saiu do catálogo fica como estava.
 */
import type { KitBox, KitItem } from './types';

const MEASURES = [
  'width',
  'height',
  'depth',
  'volume',
  'internalWidth',
  'internalHeight',
  'internalDepth',
  'internalVolume',
  'dimensionsKnown',
] as const;

export function rehydrateKitDimensions<T extends KitBox | KitItem>(
  lines: T[],
  catalog: readonly T[],
): T[] {
  if (!catalog?.length) return lines;
  let changed = false;
  const next = lines.map((line) => {
    if (line.dimensionsKnown !== undefined) return line;
    const fact = catalog.find((candidate) => candidate.id === line.id);
    if (fact?.dimensionsKnown === undefined) return line;
    changed = true;
    const measures = Object.fromEntries(
      MEASURES.filter((key) => key in fact).map((key) => [key, Reflect.get(fact, key)]),
    );
    return { ...line, ...measures };
  });
  return changed ? next : lines;
}
