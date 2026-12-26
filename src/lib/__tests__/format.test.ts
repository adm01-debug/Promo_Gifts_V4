import { describe, it, expect } from 'vitest';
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
  });
});

describe('formatCurrencyOrUnavailable', () => {
  it('formata valores positivos como BRL', () => {
    expect(formatCurrencyOrUnavailable(1234.5)).toContain('1.234,50');
    expect(formatCurrencyOrUnavailable(0.01)).toContain('0,01');
  });

  it('troca preco ausente, zero, negativo e nao finito por "Sob consulta"', () => {
    expect(formatCurrencyOrUnavailable(null)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(undefined)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(0)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(-10)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(NaN)).toBe(PRICE_UNAVAILABLE_LABEL);
    expect(formatCurrencyOrUnavailable(Infinity)).toBe(PRICE_UNAVAILABLE_LABEL);
  });

  it('mantem formatCurrency cru para zero (compatibilidade)', () => {
    expect(formatCurrency(0)).toContain('0,00');
  });
});
