import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { syncValidityDaysFromDate } from '../useQuoteBuilderState.validity';

function emDias(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
}

describe('syncValidityDaysFromDate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T10:00:00-03:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('data que bate com um preset devolve o preset', () => {
    expect(syncValidityDaysFromDate(emDias(7))).toBe('7');
    expect(syncValidityDaysFromDate(emDias(3))).toBe('3');
  });

  it('data acima do teto de 7 dias devolve o teto', () => {
    expect(syncValidityDaysFromDate(emDias(30))).toBe('7');
  });

  it('data fora dos presets devolve vazio', () => {
    expect(syncValidityDaysFromDate(emDias(5))).toBe('');
  });

  it('data no passado nao vira preset negativo', () => {
    expect(syncValidityDaysFromDate(emDias(-3))).toBe('');
  });

  it('data invalida devolve vazio', () => {
    expect(syncValidityDaysFromDate('nao-e-data')).toBe('');
  });
});
