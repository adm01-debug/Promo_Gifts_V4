import { describe, it, expect } from 'vitest';
import { formatProductPrice, formatCurrency } from '../format';

describe('formatProductPrice', () => {
  it('formata preço positivo em BRL', () => {
    expect(formatProductPrice(29.9)).toBe(formatCurrency(29.9));
  });

  it('não arredonda preço ínfimo para R$ 0,00 e mantém o mínimo de um centavo', () => {
    expect(formatProductPrice(0.004)).toBe('Sob consulta');
    expect(formatProductPrice(0.01)).toBe(formatCurrency(0.01));
  });

  it('trata preço ausente (0, nulo, indefinido, NaN, negativo) como "Sob consulta"', () => {
    expect(formatProductPrice(0)).toBe('Sob consulta');
    expect(formatProductPrice(null)).toBe('Sob consulta');
    expect(formatProductPrice(undefined)).toBe('Sob consulta');
    expect(formatProductPrice(Number.NaN)).toBe('Sob consulta');
    expect(formatProductPrice(-1)).toBe('Sob consulta');
  });

  it('usa o formatador informado quando o preço é positivo', () => {
    expect(formatProductPrice(10, (v) => `USD ${v}`)).toBe('USD 10');
  });
});
