import { describe, expect, it, vi, beforeEach } from 'vitest';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

import { blockIfStalePricesUnconfirmed } from '../stale-price-guard';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const diasAtras = (n: number) => new Date(Date.now() - n * MS_PER_DAY).toISOString();

describe('blockIfStalePricesUnconfirmed', () => {
  beforeEach(() => toastError.mockClear());

  it('lista vazia ou nula nao bloqueia', () => {
    expect(blockIfStalePricesUnconfirmed([])).toBe(false);
    expect(blockIfStalePricesUnconfirmed(null)).toBe(false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('preco fresco nao bloqueia', () => {
    expect(
      blockIfStalePricesUnconfirmed([
        { product_name: 'A', price_updated_at: diasAtras(2), price_freshness_threshold_days: 60 },
      ]),
    ).toBe(false);
  });

  it('preco defasado sem confirmacao bloqueia', () => {
    expect(
      blockIfStalePricesUnconfirmed([
        { product_name: 'A', price_updated_at: diasAtras(90), price_freshness_threshold_days: 60 },
      ]),
    ).toBe(true);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it('confirmacao posterior a atualizacao libera o item', () => {
    expect(
      blockIfStalePricesUnconfirmed([
        {
          product_name: 'A',
          price_updated_at: diasAtras(90),
          price_confirmed_at: diasAtras(1),
          price_freshness_threshold_days: 60,
        },
      ]),
    ).toBe(false);
  });

  it('confirmacao anterior a atualizacao nao vale (BUG-STALE-CONFIRM)', () => {
    expect(
      blockIfStalePricesUnconfirmed([
        {
          product_name: 'A',
          price_updated_at: diasAtras(90),
          price_confirmed_at: diasAtras(200),
          price_freshness_threshold_days: 60,
        },
      ]),
    ).toBe(true);
  });

  it('resume no maximo 3 nomes e conta o resto', () => {
    const items = ['A', 'B', 'C', 'D', 'E'].map((name) => ({
      product_name: name,
      price_updated_at: diasAtras(90),
      price_freshness_threshold_days: 60,
    }));
    expect(blockIfStalePricesUnconfirmed(items)).toBe(true);
    const [, options] = toastError.mock.calls[0];
    expect(options.description).toContain('A, B, C');
    expect(options.description).toContain('e mais 2');
  });
});
