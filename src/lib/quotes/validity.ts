/**
 * Validade padrão da proposta comercial — fonte única (RN-05: 7 dias).
 *
 * Vencida, o vendedor reemite com o preço atualizado. Todo ponto que precisa
 * de um padrão (orçamento novo, orçamento carregado sem data, modelo de
 * orçamento, kit, PDF) lê daqui em vez de repetir o número.
 */
import { addDays, format } from 'date-fns';

export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;

/*
 * O prazo vigente é `quote_commercial_rules.validity_days` (ler com `useQuoteValidityDays`
 * ou `fetchQuoteValidityDays`) e vai em `days`. Ele é o padrão e o teto: o vendedor reduz,
 * nunca aumenta, e o banco recusa o que passar (`trg_quotes_max_validity`).
 * A constante acima é só a reserva para quando a leitura falhar.
 */

/** Data de vencimento padrão (`yyyy-MM-dd`) contada a partir de `from`. */
export function defaultQuoteValidUntil(
  from: Date = new Date(),
  days: number = DEFAULT_QUOTE_VALIDITY_DAYS,
): string {
  return format(addDays(from, days), 'yyyy-MM-dd');
}

/** Traz para o teto uma data acima dele. Datas dentro do prazo ou vazias não mudam. */
export function clampQuoteValidUntil(
  validUntil: string,
  from: Date = new Date(),
  days: number = DEFAULT_QUOTE_VALIDITY_DAYS,
): string {
  const max = defaultQuoteValidUntil(from, days);
  return validUntil.slice(0, 10) > max ? max : validUntil;
}

/** Validade de uma cópia: mantém a do original se ainda valer; vencida ou vazia, prazo novo. */
export function renewQuoteValidUntil(
  validUntil: string | null | undefined,
  from: Date = new Date(),
  days: number = DEFAULT_QUOTE_VALIDITY_DAYS,
): string {
  if (!validUntil || validUntil.slice(0, 10) < format(from, 'yyyy-MM-dd')) {
    return defaultQuoteValidUntil(from, days);
  }
  return clampQuoteValidUntil(validUntil, from, days);
}
