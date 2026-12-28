import { describe, expect, it } from 'vitest';
import { calculateRealMarginPercent } from '../calculations';

describe('calculateRealMarginPercent', () => {
  it('desconta custo de produto, personalizacao e embalagem da receita', () => {
    // receita 1000; custo 300 + 50 + 150 = 500 => margem 50%
    expect(
      calculateRealMarginPercent([
        { quantity: 10, revenue: 1000, productCost: 30, personalizationCost: 50, packagingCost: 150 },
      ]),
    ).toBe(50);
  });

  it('nao calcula quando falta o custo do produto em algum item', () => {
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 400, productCost: 300 },
        { quantity: 1, revenue: 600, productCost: 0, personalizationCost: 0 },
      ]),
    ).toBeNull();
  });

  it('margem negativa quando o custo passa do preco de venda', () => {
    expect(calculateRealMarginPercent([{ quantity: 2, revenue: 200, productCost: 150 }])).toBe(-50);
  });

  it('sem itens ou sem receita nao ha margem', () => {
    expect(calculateRealMarginPercent([])).toBeNull();
    expect(calculateRealMarginPercent([{ quantity: 0, revenue: 0, productCost: 10 }])).toBeNull();
  });

  it('so com gravacao ou embalagem nao ha margem: ela sairia maior que a real', () => {
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 100, productCost: null, personalizationCost: null, packagingCost: null },
      ]),
    ).toBeNull();
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 100, productCost: Number.NaN, personalizationCost: 20 },
      ]),
    ).toBeNull();
  });

  it('arredonda para 2 casas', () => {
    expect(calculateRealMarginPercent([{ quantity: 3, revenue: 300, productCost: 33.333 }])).toBe(
      66.67,
    );
  });
});