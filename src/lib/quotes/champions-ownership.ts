/**
 * Quem decide o orçamento (decisão do dono, 13/12/2026).
 *
 * O Gifts guarda uma CÓPIA do orçamento para o vendedor montar, replicar e
 * editar. Status oficial, aprovação, recusa, pedido e follow-up são do
 * Promo Champions V2.1: a aprovação do cliente só vale por e-mail corporativo
 * (RN-24) e é registrada lá. O status volta para cá pelo callback
 * (`receive-crm-callback`), que roda no servidor e não passa por este guarda.
 *
 * Por isso o usuário do Gifts não pode gravar `approved`, `rejected` ou
 * `converted`, nem converter em pedido, nem gerar link de aprovação por clique.
 * As telas e funções antigas continuam no código, desligadas por este módulo.
 */
import { RlsDeniedError } from '@/lib/security/sanitize-error';

/** Status que só o Promo Champions grava. */
export const CHAMPIONS_OWNED_QUOTE_STATUSES = ['approved', 'rejected', 'converted'] as const;

export const CHAMPIONS_OWNERSHIP_MESSAGE = 'Aprovação e pedido ficam no Promo Champions';

export const CHAMPIONS_OWNERSHIP_DETAIL =
  'A aprovação do cliente vale só por e-mail corporativo e é registrada no Promo Champions; o status chega aqui sozinho.';

/** Mensagem para o cliente no portal público (ele não conhece o Champions). */
export const CHAMPIONS_CLIENT_RESPONSE_MESSAGE =
  'Para aprovar ou recusar este orçamento, responda por e-mail ao seu vendedor.';

/**
 * Estende `RlsDeniedError` porque é uma recusa com mensagem segura para exibir:
 * `sanitizeError` mostra o texto em vez do genérico.
 */
export class ChampionsOwnedQuoteActionError extends RlsDeniedError {
  constructor(action: string) {
    super(
      `${CHAMPIONS_OWNERSHIP_MESSAGE}: ${action} não é feito no Gifts. ${CHAMPIONS_OWNERSHIP_DETAIL}`,
    );
    this.name = 'ChampionsOwnedQuoteActionError';
  }
}

const OWNED_STATUS_LABELS: Readonly<Record<string, string>> = {
  approved: 'Aprovado',
  rejected: 'Rejeitado',
  converted: 'Convertido',
};

/** O status pertence ao Promo Champions (o Gifts só exibe)? */
export function isChampionsOwnedQuoteStatus(status: string | null | undefined): boolean {
  return CHAMPIONS_OWNED_QUOTE_STATUSES.some((owned) => owned === status);
}

/** Recusa gravar no Gifts um status que é do Promo Champions. */
export function assertQuoteStatusWritableInGifts(status: string | null | undefined): void {
  if (isChampionsOwnedQuoteStatus(status)) {
    const label = OWNED_STATUS_LABELS[String(status)] ?? String(status);
    throw new ChampionsOwnedQuoteActionError(`marcar o orçamento como "${label}"`);
  }
}

/** Recusa converter orçamento em pedido no Gifts: o pedido nasce no Promo Champions. */
export function assertQuoteOrderConversionInGifts(): void {
  if (isChampionsOwnedQuoteStatus('converted')) {
    throw new ChampionsOwnedQuoteActionError('converter em pedido');
  }
}
