import { describe, expect, it } from 'vitest';
import {
  findExistingPattern,
  parseSupplierMappings,
  propertyMappingFormSchema,
  summarizeMappings,
  toMappingSupplierCode,
} from '../property-mappings';

const valid = {
  supplier_code: 'asia',
  raw_pattern: '%bluetooth%',
  property_code: 'BLUETOOTH',
  priority: 80,
  notes: '',
};

describe('propertyMappingFormSchema', () => {
  it('aceita um cadastro válido', () => {
    expect(propertyMappingFormSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['supplier_code', ''],
    ['raw_pattern', '   '],
    ['property_code', ''],
  ])('exige %s', (campo, valor) => {
    expect(propertyMappingFormSchema.safeParse({ ...valid, [campo]: valor }).success).toBe(false);
  });

  it.each([-1, 101, 7.5, Number.NaN])('rejeita prioridade %s', (priority) => {
    expect(propertyMappingFormSchema.safeParse({ ...valid, priority }).success).toBe(false);
  });

  it('aceita prioridade 0 e 100', () => {
    expect(propertyMappingFormSchema.safeParse({ ...valid, priority: 0 }).success).toBe(true);
    expect(propertyMappingFormSchema.safeParse({ ...valid, priority: 100 }).success).toBe(true);
  });
});

const rows = parseSupplierMappings([
  {
    id: '1',
    raw_pattern: '%bluetooth%',
    property_code: 'BLUETOOTH',
    property_name: 'Bluetooth',
    category: 'feature',
    priority: 80,
    is_thermal: false,
  },
  {
    id: '2',
    raw_pattern: '%inox%',
    property_code: 'INOX',
    property_name: null,
    category: null,
    priority: 70,
    is_thermal: true,
  },
  {
    id: '3',
    raw_pattern: '%vácuo%',
    property_code: 'INOX',
    property_name: 'Inox',
    category: 'thermal',
    priority: 90,
    is_thermal: true,
  },
  { raw_pattern: 'sem id' },
]);

describe('parseSupplierMappings / summarizeMappings', () => {
  it('descarta linhas sem id e resume total, propriedades únicas e térmicas', () => {
    expect(rows).toHaveLength(3);
    expect(summarizeMappings(rows)).toEqual({ total: 3, uniqueProperties: 2, thermal: 2 });
  });

  it('retorno não-lista vira lista vazia', () => {
    expect(parseSupplierMappings(null)).toEqual([]);
    expect(summarizeMappings([])).toEqual({ total: 0, uniqueProperties: 0, thermal: 0 });
  });
});

describe('findExistingPattern', () => {
  it('acha o mesmo texto (com trim) para avisar que será sobrescrito', () => {
    expect(findExistingPattern(rows, '  %inox% ')?.id).toBe('2');
    expect(findExistingPattern(rows, '%novo%')).toBeUndefined();
  });
});

describe('toMappingSupplierCode', () => {
  it('suppliers.code em maiúsculas vira o código minúsculo do de-para', () => {
    expect(toMappingSupplierCode('ASIA')).toBe('asia');
    expect(toMappingSupplierCode(undefined)).toBe('');
  });
});
