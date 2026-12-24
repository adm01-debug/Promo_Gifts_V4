import { describe, expect, it } from 'vitest';
import { groupProperties, mergeCertificates, type ProductPropertyRow } from '../useProductProperties';

function row(over: Partial<ProductPropertyRow>): ProductPropertyRow {
  return {
    property_code: 'x',
    property_name: 'Nome',
    property_category: 'material',
    property_value: 'true',
    icon_code: '',
    is_thermal: false,
    ...over,
  };
}

describe('groupProperties', () => {
  it('esconde propriedades falsas e agrupa por categoria com térmico primeiro', () => {
    const groups = groupProperties([
      row({ property_code: 'inox', property_name: 'Aço inox', property_category: 'material' }),
      row({ property_code: 'bpa', property_name: 'BPA free', property_category: 'certification' }),
      row({
        property_code: 'term',
        property_name: 'Térmico',
        property_category: 'thermal',
        is_thermal: true,
      }),
      row({ property_code: 'off', property_name: 'Desligada', property_value: 'false' }),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['thermal', 'material', 'certification']);
    expect(groups.flatMap((g) => g.items.map((i) => i.code))).not.toContain('off');
    expect(groups[0].items[0].isThermal).toBe(true);
  });

  it('mostra o valor quando ele não é apenas verdadeiro', () => {
    const [g] = groupProperties([
      row({ property_name: 'Capacidade', property_value: '500 ml', property_category: 'thermal' }),
    ]);
    expect(g.items[0].label).toBe('Capacidade: 500 ml');
  });

  it('lista vazia gera nenhum grupo', () => {
    expect(groupProperties([])).toEqual([]);
  });
});

describe('mergeCertificates (Medallion 4.3 item 4)', () => {
  it('cria o grupo Certificações quando só a Ouro tem certificados', () => {
    const out = mergeCertificates([], ['Food Safety', ' BPA Free ', 7, '']);
    expect(out).toHaveLength(1);
    expect(out[0].category).toBe('certification');
    expect(out[0].items.map((i) => i.label)).toEqual(['Food Safety', 'BPA Free']);
  });

  it('não repete o que product_properties já mostra e mantém a ordem dos grupos', () => {
    const groups = [
      { category: 'certification', label: 'Certificações', items: [{ code: 'x', label: 'REACH', isThermal: false, iconCode: null }] },
    ];
    const out = mergeCertificates(groups, ['reach', 'FSC']);
    expect(out[0].items.map((i) => i.label)).toEqual(['REACH', 'FSC']);
    expect(mergeCertificates(groups, null)).toBe(groups);
  });
});
