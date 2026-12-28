import { describe, expect, it, vi } from 'vitest';
import { resolveKitAICompositions } from '../ai-composition';
import * as recommendations from '../box-recommendations';
import type { KitAISuggestionBrief, KitBox, KitItem } from '../types';

vi.mock('../box-recommendations', async (importOriginal) => {
  const original = await importOriginal<typeof recommendations>();
  return { ...original, rankBoxesForItems: vi.fn(original.rankBoxesForItems) };
});

const box: KitBox = {
  id: 'box',
  name: 'Caixa',
  sku: 'CX',
  imageUrl: null,
  price: 10,
  internalWidth: 100,
  internalHeight: 100,
  internalDepth: 100,
  internalVolume: 1_000_000,
};
const items: KitItem[] = Array.from({ length: 60 }, (_, index) => ({
  id: `p${index}`,
  name: `Produto ${index}`,
  sku: `S${index}`,
  imageUrl: null,
  price: 5,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 1,
}));
const brief = (min: number, max: number): KitAISuggestionBrief => ({
  kit_type: 'montado',
  box_keywords: [],
  item_keywords: [],
  target_price_brl: { min, max },
  narrative: '',
});

describe('sugestão com orçamento impossível', () => {
  it.each([
    ['teto menor que caixa mais item', 0, 12],
    ['piso maior que qualquer composição', 5_000, 6_000],
  ])('%s: responde sem percorrer o catálogo', (_label, min, max) => {
    vi.mocked(recommendations.rankBoxesForItems).mockClear();
    expect(resolveKitAICompositions(brief(min, max), items, [box])).toEqual([]);
    expect(recommendations.rankBoxesForItems).not.toHaveBeenCalled();
  });

  it('orçamento possível continua sugerindo', () => {
    expect(resolveKitAICompositions(brief(0, 100), items, [box]).length).toBeGreaterThan(0);
  });
});
