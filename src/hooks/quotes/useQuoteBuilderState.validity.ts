import { useCallback, useState } from 'react';
import { startOfDay } from 'date-fns';
import {
  clampQuoteValidUntil,
  DEFAULT_QUOTE_VALIDITY_DAYS,
  defaultQuoteValidUntil,
} from '@/lib/quotes/validity';

const VALIDITY_PRESETS = [1, 3, 7];

/** Prazos oferecidos ao vendedor: os atalhos que cabem no teto, mais o próprio teto. */
export function validityOptions(maxDays: number): number[] {
  return [...new Set([...VALIDITY_PRESETS.filter((d) => d < maxDays), maxDays])];
}

export function syncValidityDaysFromDate(
  dateStr: string,
  maxDays: number = DEFAULT_QUOTE_VALIDITY_DAYS,
): string {
  try {
    const daysFromNow = Math.round(
      (new Date(dateStr).getTime() - startOfDay(new Date()).getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysFromNow > maxDays) return String(maxDays);
    return validityOptions(maxDays).includes(daysFromNow) ? String(daysFromNow) : '';
  } catch {
    return '';
  }
}

/**
 * Validade do construtor: sem escolha, vale o prazo vigente; o teto é aplicado em qualquer
 * origem (seletor, rascunho antigo, orçamento carregado ou modelo). O corte é feito na
 * leitura, para a regra que chega depois da tela não deixar a data presa no valor antigo.
 */
export function useQuoteValidUntil(days: number = DEFAULT_QUOTE_VALIDITY_DAYS) {
  const [chosen, setValidUntil] = useState<string | null>(null);
  const validUntil =
    chosen === null
      ? defaultQuoteValidUntil(new Date(), days)
      : clampQuoteValidUntil(chosen, new Date(), days);
  const set = useCallback((v: string) => setValidUntil(v), []);
  return [validUntil, set] as const;
}
