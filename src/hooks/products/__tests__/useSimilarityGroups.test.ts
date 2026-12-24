import { describe, expect, it } from 'vitest';
import {
  escapeSearchTerm,
  filterGroups,
  summarizeGroups,
  type SimilarityGroup,
} from '../useSimilarityGroups';

function group(over: Partial<SimilarityGroup>): SimilarityGroup {
  return {
    id: 'g',
    name: 'Garrafas | Aluminio',
    materialFamily: 'ALUMINIO',
    capacityBand: 'ALL',
    isActive: true,
    matchSource: 'automatic_v3_intra',
    notes: null,
    memberCount: 3,
    ...over,
  };
}

describe('summarizeGroups', () => {
  it('conta ativos, desativados e produtos', () => {
    const s = summarizeGroups([
      group({ id: '1', memberCount: 3 }),
      group({ id: '2', isActive: false, memberCount: 5 }),
    ]);
    expect(s).toMatchObject({ activeGroups: 1, inactiveGroups: 1, totalMembers: 8 });
  });
});

describe('filterGroups', () => {
  const all = [
    group({ id: '1' }),
    group({ id: '2', name: 'Canetas | Plastico', materialFamily: 'PLASTICO' }),
  ];

  it('filtra por material e por nome sem diferenciar maiúsculas', () => {
    expect(filterGroups(all, '', 'PLASTICO').map((g) => g.id)).toEqual(['2']);
    expect(filterGroups(all, 'GARRAFAS', null).map((g) => g.id)).toEqual(['1']);
    expect(filterGroups(all, '', null)).toHaveLength(2);
  });
});

describe('escapeSearchTerm', () => {
  it('neutraliza curingas e separadores do filtro .or()', () => {
    expect(escapeSearchTerm(' 50%_a,b(c) ')).toBe('50\\%\\_a b c');
  });
});
