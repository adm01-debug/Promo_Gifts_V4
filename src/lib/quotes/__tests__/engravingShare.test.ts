import { describe, expect, it } from 'vitest';
import { ENGRAVING_SHARE_WARNING, engravingShareAboveLimit } from '../engravingShare';

const item = (totais: number[], extra: Record<string, unknown> = {}) => ({
  quantity: 10,
  unit_price: 10,
  personalizations: totais.map((total_cost) => ({ technique_id: 't', total_cost })),
  ...extra,
});

describe('aviso de gravação acima de metade do valor do item', () => {
  it('o limite é 50%', () => {
    expect(ENGRAVING_SHARE_WARNING).toBe(0.5);
  });

  it('não avisa abaixo nem em 50% exato; avisa a partir de um centavo acima', () => {
    expect(engravingShareAboveLimit(item([49.99]))).toBeNull();
    expect(engravingShareAboveLimit(item([50]))).toBeNull();
    expect(engravingShareAboveLimit(item([50.01]))).toBe(51);
  });

  it('soma as gravações do item', () => {
    expect(engravingShareAboveLimit(item([30, 30]))).toBe(60);
  });

  it('usa o maior entre gravação e setup quando o total não veio', () => {
    const semTotal = {
      quantity: 10,
      unit_price: 10,
      personalizations: [{ technique_id: 't', unit_cost: 2, setup_cost: 80 }],
    };
    expect(engravingShareAboveLimit(semTotal)).toBe(80);
  });

  it('ignora a gravação que o fornecedor já inclui', () => {
    expect(
      engravingShareAboveLimit({
        quantity: 10,
        unit_price: 10,
        personalizations: [{ technique_id: 't', total_cost: 90, supplier_engraved: true }],
      }),
    ).toBeNull();
  });

  it('item sem valor de produto não gera aviso', () => {
    expect(engravingShareAboveLimit(item([50], { unit_price: 0 }))).toBeNull();
  });
});
