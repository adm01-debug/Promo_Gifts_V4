/**
 * Paridade tela × banco: os mesmos casos passam por `tests/sql/quote-totals`, que
 * confere a conta gravada pela migration 20270103130000.
 */
import { describe, expect, it } from 'vitest';
import casos from '../../../../tests/fixtures/quote-totals-parity.json';
import { calculateQuoteTotals, round2 } from '@/hooks/quotes/quoteHelpers';
import type { Quote, QuoteItem } from '@/hooks/quotes/quoteTypes';

describe('total do orçamento igual ao do banco', () => {
  it.each(casos.map((c, i) => [i + 1, c] as const))('caso %i', (_n, caso) => {
    const totais = calculateQuoteTotals(
      caso.quote as Partial<Quote>,
      caso.items as unknown as QuoteItem[],
    );
    expect(totais).toMatchObject(caso.esperado);
  });

  it('arredonda meio centavo como o banco', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(-1.005)).toBe(-1.01);
    expect(round2(8.325)).toBe(8.33);
    expect(round2(Number.NaN)).toBe(0);
  });
});
