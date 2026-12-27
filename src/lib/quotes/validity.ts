/**
 * Validade da proposta comercial — fonte única na tela.
 *
 * O prazo é parâmetro da empresa (`quote_commercial_rules.validity_days`, tela de regras
 * comerciais) e começa em 7 dias (RN-05). `useCommercialRules` o entrega aqui ao carregar.
 *
 * Vencida, o vendedor reemite com o preço atualizado. Todo ponto que precisa
 * de um padrão (orçamento novo, orçamento carregado sem data, modelo de
 * orçamento, kit, PDF) lê daqui em vez de repetir o número.
 */
import { addDays, format } from 'date-fns';

/** Prazo inicial, usado até a leitura do parâmetro chegar. */
export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;

/**
 * Teto da validade (decisão do dono, 14/12/2026): o vendedor pode reduzir, nunca
 * aumentar. O banco recusa o que passar disso (gatilho `trg_quotes_max_validity`).
 */
export const MAX_QUOTE_VALIDITY_DAYS = DEFAULT_QUOTE_VALIDITY_DAYS;

/** Data de vencimento padrão (`yyyy-MM-dd`) contada a partir de `from`. */
export function defaultQuoteValidUntil(from: Date = new Date()): string {
  return format(addDays(from, prazoVigente), 'yyyy-MM-dd');
}

/** Traz para o teto uma data acima dele. Datas dentro do prazo ou vazias não mudam. */
export function clampQuoteValidUntil(validUntil: string, from: Date = new Date()): string {
  const max = defaultQuoteValidUntil(from);
  return validUntil.slice(0, 10) > max ? max : validUntil;
}

/** Validade de uma cópia: mantém a do original se ainda valer; vencida ou vazia, prazo novo. */
export function renewQuoteValidUntil(
  validUntil: string | null | undefined,
  from: Date = new Date(),
): string {
  if (!validUntil || validUntil.slice(0, 10) < format(from, 'yyyy-MM-dd')) {
    return defaultQuoteValidUntil(from);
  }
  return clampQuoteValidUntil(validUntil, from);
}

/** Traz para o teto uma data acima dele. Datas dentro do prazo ou vazias não mudam. */
export function clampQuoteValidUntil(validUntil: string, from: Date = new Date()): string {
  const max = defaultQuoteValidUntil(from);
  return validUntil.slice(0, 10) > max ? max : validUntil;
}

/** Validade de uma cópia: mantém a do original se ainda valer; vencida ou vazia, prazo novo. */
export function renewQuoteValidUntil(
  validUntil: string | null | undefined,
  from: Date = new Date(),
): string {
  if (!validUntil || validUntil.slice(0, 10) < format(from, 'yyyy-MM-dd')) {
    return defaultQuoteValidUntil(from);
  }
  return clampQuoteValidUntil(validUntil, from);
}
