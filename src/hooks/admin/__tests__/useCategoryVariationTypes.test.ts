import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/rls-denial-logger', () => ({ isRlsDenialError: () => false }));

import {
  resolveEffectiveVariationTypes,
  type VariationTypeLink,
} from '../useCategoryVariationTypes';
import { clampRelevance, sortMarketingLinks } from '../useCategoryMarketingLinks';

function link(partial: Partial<VariationTypeLink> & Pick<VariationTypeLink, 'categoryId' | 'variationTypeId'>): VariationTypeLink {
  return {
    id: `${partial.categoryId}-${partial.variationTypeId}`,
    name: partial.variationTypeId.toUpperCase(),
    isRequired: false,
    inheritFromParent: true,
    displayOrder: 0,
    isActive: true,
    ...partial,
  };
}

// raiz -> filha -> neta
const parentOf = new Map<string, string | null>([
  ['raiz', null],
  ['filha', 'raiz'],
  ['neta', 'filha'],
]);

describe('resolveEffectiveVariationTypes', () => {
  it('herda do pai quando o vínculo do pai vale para as subcategorias', () => {
    const result = resolveEffectiveVariationTypes('neta', parentOf, [
      link({ categoryId: 'raiz', variationTypeId: 'cor' }),
      link({ categoryId: 'filha', variationTypeId: 'tamanho', displayOrder: 1 }),
    ]);
    expect(result.map((r) => [r.link.variationTypeId, r.inheritedFromCategoryId])).toEqual([
      ['cor', 'raiz'],
      ['tamanho', 'filha'],
    ]);
  });

  it('não herda quando inherit_from_parent é falso nem vínculo desativado', () => {
    const result = resolveEffectiveVariationTypes('filha', parentOf, [
      link({ categoryId: 'raiz', variationTypeId: 'cor', inheritFromParent: false }),
      link({ categoryId: 'raiz', variationTypeId: 'tamanho', isActive: false }),
    ]);
    expect(result).toEqual([]);
  });

  it('o vínculo da própria categoria vence o herdado e vale mesmo com inherit falso', () => {
    const result = resolveEffectiveVariationTypes('filha', parentOf, [
      link({ categoryId: 'raiz', variationTypeId: 'cor', isRequired: false }),
      link({ categoryId: 'filha', variationTypeId: 'cor', isRequired: true, inheritFromParent: false }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].link.isRequired).toBe(true);
    expect(result[0].inheritedFromCategoryId).toBeNull();
  });

  it('ordena por display_order e não entra em laço com ciclo de pais', () => {
    const ciclo = new Map<string, string | null>([
      ['a', 'b'],
      ['b', 'a'],
    ]);
    const result = resolveEffectiveVariationTypes('a', ciclo, [
      link({ categoryId: 'a', variationTypeId: 'z', displayOrder: 2 }),
      link({ categoryId: 'b', variationTypeId: 'y', displayOrder: 1 }),
    ]);
    expect(result.map((r) => r.link.variationTypeId)).toEqual(['y', 'z']);
  });
});

describe('marketing por categoria', () => {
  it('relevância fica entre 1 e 10 (CHECK do banco)', () => {
    expect(clampRelevance(0)).toBe(1);
    expect(clampRelevance(11)).toBe(10);
    expect(clampRelevance(6.4)).toBe(6);
    expect(clampRelevance(Number.NaN)).toBe(5);
  });

  it('ordena por relevância, depois principal, depois nome', () => {
    const sorted = sortMarketingLinks([
      { name: 'B', relevanceScore: 5, isPrimary: false },
      { name: 'A', relevanceScore: 5, isPrimary: false },
      { name: 'C', relevanceScore: 5, isPrimary: true },
      { name: 'D', relevanceScore: 9, isPrimary: false },
    ]);
    expect(sorted.map((s) => s.name)).toEqual(['D', 'C', 'A', 'B']);
  });
});
