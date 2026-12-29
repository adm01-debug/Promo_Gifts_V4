/**
 * RB-034 / RN-05 — a proposta vale 7 dias. Orçamento carregado sem data não
 * pode cair para 30 dias, e o padrão vem de uma constante só.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applyLoadedQuote, type LoadedQuoteSetters } from '../useQuoteBuilderState.helpers';
import { act, renderHook } from '@testing-library/react';
import { useQuoteValidUntil } from '../useQuoteBuilderState.validity';
import { sanitizeMessage } from '@/lib/security/sanitize-message';
import {
  DEFAULT_QUOTE_VALIDITY_DAYS,
  quoteValidityOptions,
  setQuoteValidityDays,
  defaultQuoteValidUntil,
  renewQuoteValidUntil,
} from '@/lib/quotes/validity';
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

  it('orçamento com data salva dentro do prazo mantém a data do banco', () => {
    const s = setters();
    applyLoadedQuote({ status: 'draft', valid_until: '2026-12-09' } as unknown as Quote, s);
    expect(s.setValidUntil).toHaveBeenCalledWith('2026-12-09');
  });

  it('data antiga acima de 7 dias volta para o teto, em qualquer origem', () => {
    const s = setters();
    applyLoadedQuote({ status: 'draft', valid_until: '2026-12-21' } as unknown as Quote, s);
    expect(s.setValidityDays).toHaveBeenCalledWith('7');

    const { result } = renderHook(() => useQuoteValidUntil());
    act(() => result.current[1]('2026-12-21'));
    expect(result.current[0]).toBe('2026-12-13');
    act(() => result.current[1]('2026-12-07'));
    expect(result.current[0]).toBe('2026-12-07');
  });

  it('cópia de orçamento: mantém prazo vigente, renova o vencido e corta o excedente', () => {
    expect(renewQuoteValidUntil('2026-12-08')).toBe('2026-12-08');
    expect(renewQuoteValidUntil('2026-12-05')).toBe('2026-12-13');
    expect(renewQuoteValidUntil(null)).toBe('2026-12-13');
    expect(renewQuoteValidUntil('2027-01-05')).toBe('2026-12-13');
  });

  it('o prazo segue o parâmetro da empresa', () => {
    setQuoteValidityDays(10);
    try {
      expect(defaultQuoteValidUntil()).toBe('2026-12-16');
      expect(renewQuoteValidUntil('2027-01-05')).toBe('2026-12-16');
      expect(quoteValidityOptions()).toEqual([1, 3, 7, 10]);
      expect(quoteValidityOptions(5)).toEqual([1, 3, 5]);
      setQuoteValidityDays(0);
      expect(defaultQuoteValidUntil()).toBe('2026-12-16');
    } finally {
      setQuoteValidityDays(DEFAULT_QUOTE_VALIDITY_DAYS);
    }
  });

  it('as recusas do banco chegam legíveis ao vendedor', () => {
    const validade =
      'A validade da proposta é de no máximo 7 dias (até 13/12/2026). O vendedor pode reduzir, nunca aumentar.';
    const minimo =
      'Pedido de R$ 100.00 abaixo do mínimo de R$ 3500.00. Fale com o Coordenador Comercial para liberar.';
    for (const message of [validade, minimo]) {
      expect(sanitizeMessage({ code: '23514', message })).toBe(message);
    }
  });
});
