import { useCallback, useState } from 'react';
import { startOfDay } from 'date-fns';
import {
  clampQuoteValidUntil,
  defaultQuoteValidUntil,
  quoteValidityDays,
  quoteValidityOptions,
} from '@/lib/quotes/validity';

export function syncValidityDaysFromDate(dateStr: string): string {
  try {
    const daysFromNow = Math.round(
      (new Date(dateStr).getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysFromNow > quoteValidityDays()) return String(quoteValidityDays());
    return quoteValidityOptions().includes(daysFromNow) ? String(daysFromNow) : '';
  } catch {
    return '';
  }
}

/**
 * Validade do construtor com o teto vigente aplicado em qualquer origem:
 * seletor, rascunho antigo, orçamento carregado ou modelo.
 */
export function useQuoteValidUntil() {
  const [validUntil, setRaw] = useState(() => defaultQuoteValidUntil());
  const setValidUntil = useCallback((v: string) => setRaw(clampQuoteValidUntil(v)), []);
  return [validUntil, setValidUntil] as const;
}
