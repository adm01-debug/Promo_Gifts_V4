/**
 * RB-034 / RN-05 — a proposta vale 7 dias. Orçamento carregado sem data não
 * pode cair para 30 dias, e o padrão vem de uma constante só.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyLoadedQuote, type LoadedQuoteSetters } from '../useQuoteBuilderState.helpers';
import { DEFAULT_QUOTE_VALIDITY_DAYS, defaultQuoteValidUntil } from '@/lib/quotes/validity';
import type { Quote } from '../quoteTypes';

function setters(): LoadedQuoteSetters {
  const fns = new Map<string, ReturnType<typeof vi.fn>>();
  return new Proxy({} as LoadedQuoteSetters, {
    get(_t, prop: string) {
      if (prop === 'baselineUpdatedAtRef' || prop === 'quoteVersionRef') {
        return { current: null };
      }
      if (!fns.has(prop)) fns.set(prop, vi.fn());
      return fns.get(prop);
    },
  });
}

describe('validade padrão da proposta (RN-05)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 10, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('é de 7 dias', () => {
    expect(DEFAULT_QUOTE_VALIDITY_DAYS).toBe(7);
    expect(defaultQuoteValidUntil()).toBe('2026-12-13');
  });

  it('orçamento carregado sem data mostra 7 dias, não 30', () => {
    const s = setters();
    applyLoadedQuote({ status: 'draft', valid_until: null } as unknown as Quote, s);
    expect(s.setValidUntil).toHaveBeenCalledWith('2026-12-13');
    expect(s.setValidityDays).not.toHaveBeenCalled();
  });

  it('orçamento com data salva mantém a data do banco', () => {
    const s = setters();
    applyLoadedQuote({ status: 'draft', valid_until: '2026-12-21' } as unknown as Quote, s);
    expect(s.setValidUntil).toHaveBeenCalledWith('2026-12-21');
    expect(s.setValidityDays).toHaveBeenCalledWith('15');
  });
});
