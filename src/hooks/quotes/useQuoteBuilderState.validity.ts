import { useCallback, useState } from 'react';
import { startOfDay } from 'date-fns';
import {
  clampQuoteValidUntil,
  defaultQuoteValidUntil,
  MAX_QUOTE_VALIDITY_DAYS,
} from '@/lib/quotes/validity';

const VALIDITY_PRESETS = ['1', '3', '7'] as const;

export function syncValidityDaysFromDate(dateStr: string): string {
  try {
    const daysFromNow = Math.round(
      (new Date(dateStr).getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysFromNow > MAX_QUOTE_VALIDITY_DAYS) return String(MAX_QUOTE_VALIDITY_DAYS);
    return VALIDITY_PRESETS.find((p) => parseInt(p, 10) === daysFromNow) ?? '';
  } catch {
    return '';
  }
}

/**
 * Validade do construtor com o teto de 7 dias aplicado em qualquer origem:
 * seletor, rascunho antigo, orçamento carregado ou modelo.
 */
export function useQuoteValidUntil() {
  const [validUntil, setRaw] = useState(() => defaultQuoteValidUntil());
  const setValidUntil = useCallback((v: string) => setRaw(clampQuoteValidUntil(v)), []);
  return [validUntil, setValidUntil] as const;
}
