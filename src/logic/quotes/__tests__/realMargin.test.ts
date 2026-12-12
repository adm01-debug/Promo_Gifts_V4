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

  it('ignora item sem nenhum custo conhecido para nao inflar a margem', () => {
    // o item sem custo nao entra na receita nem no custo: so o primeiro conta
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 400, productCost: 300 },
        { quantity: 1, revenue: 600, productCost: 0, personalizationCost: 0 },
      ]),
    ).toBe(25);
  });

  it('margem negativa quando o custo passa do preco de venda', () => {
    expect(calculateRealMarginPercent([{ quantity: 2, revenue: 200, productCost: 150 }])).toBe(-50);
  });

  it('sem itens ou sem receita retorna zero', () => {
    expect(calculateRealMarginPercent([])).toBe(0);
    expect(calculateRealMarginPercent([{ quantity: 0, revenue: 0, productCost: 10 }])).toBe(0);
  });

  it('trata custo nulo ou invalido como ausente', () => {
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 100, productCost: null, personalizationCost: null, packagingCost: null },
      ]),
    ).toBe(0);
    expect(
      calculateRealMarginPercent([
        { quantity: 1, revenue: 100, productCost: Number.NaN, personalizationCost: 20 },
      ]),
    ).toBe(80);
  });

  it('arredonda para 2 casas', () => {
    expect(calculateRealMarginPercent([{ quantity: 3, revenue: 300, productCost: 33.333 }])).toBe(
      66.67,
    );
  });
});