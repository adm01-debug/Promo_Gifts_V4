/**
 * Validade padrão da proposta comercial — fonte única (RN-05: 7 dias).
 *
 * Vencida, o vendedor reemite com o preço atualizado. Todo ponto que precisa
 * de um padrão (orçamento novo, orçamento carregado sem data, modelo de
 * orçamento, kit, PDF) lê daqui em vez de repetir o número.
 */
import { addDays, format } from 'date-fns';

export const DEFAULT_QUOTE_VALIDITY_DAYS = 7;

/** Data de vencimento padrão (`yyyy-MM-dd`) contada a partir de `from`. */
export function defaultQuoteValidUntil(from: Date = new Date()): string {
  return format(addDays(from, DEFAULT_QUOTE_VALIDITY_DAYS), 'yyyy-MM-dd');
}
