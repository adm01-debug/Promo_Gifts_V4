import { describe, it, expect } from 'vitest';
<<<<<<< HEAD
import {
  formatCurrency,
  formatCurrencyOrUnavailable,
  PRICE_UNAVAILABLE_LABEL,
} from '../format';

describe('formatCurrencyOrUnavailable', () => {
  it('formata valores positivos como BRL', () => {
    expect(formatCurrencyOrUnavailable(1234.5)).toContain('1.234,50');
    expect(formatCurrencyOrUnavailable(0.01)).toContain('0,01');
  });

  it('troca preço ausente por "Sob consulta" em vez de R$ 0,00', () => {
    expect(formatCurrencyOrUnavailable(null)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(undefined)).toBe(PRICE_UNAVAILABLE_LABEL);
  });

  it('troca zero e negativos por "Sob consulta"', () => {
    expect(formatCurrencyOrUnavailable(0)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(-10)).toBe(PRICE_UNAVAILABLE_LABEL);
  });

  it('troca valores não finitos por "Sob consulta"', () => {
    expect(formatCurrencyOrUnavailable(NaN)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(Infinity)).toBe(PRICE_UNAVAILABLE_LABEL);
  });

  it('mantém formatCurrency cru para zero (compatibilidade)', () => {
    expect(formatCurrency(0)).toContain('0,00');
=======
import { formatProductPrice, formatCurrency } from '../format';

describe('formatProductPrice', () => {
  it('formata preço positivo em BRL', () => {
    expect(formatProductPrice(29.9)).toBe(formatCurrency(29.9));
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
>>>>>>> origin/copilot/fix-preco-zero-catalogo-final-261225-0700
  });
});