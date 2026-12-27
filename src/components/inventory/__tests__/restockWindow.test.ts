import { describe, expect, it } from 'vitest';
import { getRestockSince, withRestockWindow } from '../restockWindow';

const now = new Date(2026, 11, 27, 12);

describe('janela do "Chegou"', () => {
  it('limita a 7 dias e respeita um período mais curto', () => {
    expect(getRestockSince(null, now)).toBe('2026-12-20');
    expect(getRestockSince('2026-11-27', now)).toBe('2026-12-20');
    expect(getRestockSince('2026-12-27', now)).toBe('2026-12-27');
  });

  it('troca o contador de reposição e o total pelos da semana', () => {
    const period = { stockout: 3, low_stock: 2, novelties: 1, restocks: 40, total: 46 };
    const week = { ...period, restocks: 4 };
    expect(withRestockWindow(period, week)).toEqual({ ...period, restocks: 4, total: 10 });
    expect(withRestockWindow(undefined, undefined).total).toBe(0);
  });
});
