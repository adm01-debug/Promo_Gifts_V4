import { describe, expect, it } from 'vitest';
import { applyVoiceFilterPatch } from '@/lib/filters/voiceFilterPatch';
import type { FilterState } from '@/components/filters/FilterPanel';

const base = {
  search: '',
  categories: [],
  colors: [],
  materiais: [],
  gender: [],
  publicoAlvo: [],
  priceRange: [0, 9999],
  inStock: false,
  isKit: false,
  featured: false,
  isNew: false,
  hasPersonalization: false,
  onSale: false,
  minStock: 0,
} as unknown as FilterState;

describe('applyVoiceFilterPatch — preço ditado por voz', () => {
  it('ignora preço que o reconhecimento devolveu como NaN', () => {
    const next = applyVoiceFilterPatch(base, { minPrice: Number.NaN, maxPrice: Number.NaN });
    expect(next.priceRange).toEqual([0, 9999]);
  });

  it('não deixa preço negativo entrar no filtro', () => {
    const next = applyVoiceFilterPatch(base, { minPrice: -30, maxPrice: 45 });
    expect(next.priceRange).toEqual([0, 45]);
  });

  it('troca de ordem quando o valor mínimo ditado é maior que o máximo', () => {
    const next = applyVoiceFilterPatch(base, { minPrice: 80, maxPrice: 20 });
    expect(next.priceRange).toEqual([20, 80]);
  });

  it('preserva o teto herdado quando só o mínimo é ditado', () => {
    const current = { ...base, priceRange: [0, 150] } as FilterState;
    const next = applyVoiceFilterPatch(current, { minPrice: 30 });
    expect(next.priceRange).toEqual([30, 150]);
  });
});
