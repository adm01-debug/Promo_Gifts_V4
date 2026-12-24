import { describe, expect, it } from 'vitest';
import {
  activeDefinitionsInGroup,
  describeWriteError,
  normalizePossibleValues,
  parsePossibleValues,
  reorderPairs,
  slugifyAttribute,
  validateDefinition,
  validateGroup,
  type DefinitionFormValues,
} from '../attributeUtils';

const base: DefinitionFormValues = {
  name: 'Tempo quente',
  display_name: 'Tempo quente',
  description: '',
  group_id: 'g1',
  data_type: 'number',
  unit: 'h',
  possible_values_text: '',
  is_filterable: true,
  is_comparable: true,
  is_visible: true,
  is_searchable: false,
  is_required: false,
  is_active: true,
  display_order: 0,
};

describe('attributeUtils', () => {
  it('gera chave com underscore, sem acento', () => {
    expect(slugifyAttribute('Diâmetro da Boca')).toBe('diametro_da_boca');
  });

  it('recusa slug duplicado na criação, mas não na edição', () => {
    const taken = ['tempo_quente'];
    expect(validateDefinition(base, { isNew: true, takenSlugs: taken }).name).toMatch(/Já existe/);
    expect(validateDefinition(base, { isNew: false, takenSlugs: taken }).name).toBeUndefined();
  });

  it('exige opções para tipo lista', () => {
    const lista = { ...base, data_type: 'select' as const };
    expect(
      validateDefinition(lista, { isNew: false, takenSlugs: [] }).possible_values_text,
    ).toBeTruthy();
    expect(
      validateDefinition(
        { ...lista, possible_values_text: 'A\nB' },
        { isNew: false, takenSlugs: [] },
      ),
    ).toEqual({});
  });

  it('exige grupo e rótulo', () => {
    const errs = validateDefinition(
      { ...base, group_id: '', display_name: ' ' },
      { isNew: false, takenSlugs: [] },
    );
    expect(errs.group_id).toBeTruthy();
    expect(errs.display_name).toBeTruthy();
  });

  it('valida nome e slug do grupo', () => {
    const v = { name: 'Materiais', description: '', icon: 'layers', is_active: true };
    expect(validateGroup(v, { isNew: true, takenSlugs: ['materiais'] }).name).toMatch(/Já existe/);
    expect(validateGroup({ ...v, name: '' }, { isNew: true, takenSlugs: [] }).name).toBeTruthy();
    expect(validateGroup(v, { isNew: true, takenSlugs: [] })).toEqual({});
  });

  it('normaliza e lê possible_values', () => {
    expect(normalizePossibleValues(' A \n\na\nB\r\n')).toEqual(['A', 'B']);
    expect(parsePossibleValues(['x', { value: 'y' }, { label: 3 }, null])).toEqual(['x', 'y', '3']);
    expect(parsePossibleValues(null)).toEqual([]);
  });

  it('troca ordem de vizinhos e ignora limites', () => {
    const items = [
      { id: 'a', display_order: 1 },
      { id: 'b', display_order: 2 },
      { id: 'c', display_order: 3 },
    ];
    expect(reorderPairs(items, 1, -1)).toEqual([
      { id: 'b', display_order: 1 },
      { id: 'a', display_order: 2 },
    ]);
    expect(reorderPairs(items, 0, -1)).toEqual([]);
    expect(reorderPairs(items, 2, 1)).toEqual([]);
  });

  it('conta definições ativas do grupo', () => {
    const defs = [
      { group_id: 'g1', is_active: true },
      { group_id: 'g1', is_active: false },
      { group_id: 'g2', is_active: true },
    ];
    expect(activeDefinitionsInGroup('g1', defs)).toBe(1);
  });

  it('traduz erro de RLS e de unicidade', () => {
    expect(describeWriteError({ code: '42501' })).toMatch(/Sem permissão/);
    expect(describeWriteError({ code: '23505' })).toMatch(/Já existe/);
    expect(describeWriteError(new Error('x'))).toMatch(/Não foi possível/);
  });
});
