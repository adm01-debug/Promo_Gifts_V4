/**
 * Preço sem referência pode pedir aprovação para finalizar: três chaves em `quote_commercial_rules`,
 * que a gestão liga na tela de regras (item à mão, nome diferente do catálogo e gravação).
 *
 * Quem decide é o banco (`fn_quote_motivos_de_aprovacao`). Aqui a tela antecipa o que dá para ver sem
 * consultar a tabela oficial e reconhece a recusa do servidor, para abrir o pedido em vez de só dar erro.
 */
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

export type FreePriceMode = 'livre' | 'pede_aprovacao';

export interface PriceRules {
  manualItem: FreePriceMode;
  catalogName: FreePriceMode;
  engravingPrice: FreePriceMode;
}

export const PRICE_RULES_OFF: PriceRules = {
  manualItem: 'livre',
  catalogName: 'livre',
  engravingPrice: 'livre',
};

export const toFreePriceMode = (value: string): FreePriceMode =>
  value === 'pede_aprovacao' ? 'pede_aprovacao' : 'livre';

const REASON_LABEL: Record<string, string> = {
  item_manual: 'Item digitado à mão',
  item_diferente_do_catalogo: 'Nome ou código diferente do catálogo',
  gravacao_sem_custo: 'Gravação sem custo',
  gravacao_fora_da_tabela: 'Gravação fora da tabela oficial',
  gravacao_abaixo_da_tabela: 'Gravação abaixo do menor preço da tabela',
};

/** O que o resumo do orçamento precisa saber para oferecer o pedido de aprovação. */
export interface PriceApproval {
  reasons: string[];
  /** O servidor recusou finalizar exatamente estes itens. */
  refused: boolean;
}

export const NO_PRICE_APPROVAL: PriceApproval = { reasons: [], refused: false };

export function priceReasonLabel(reason: string): string {
  return REASON_LABEL[reason] ?? reason;
}

/** Motivos que a tela já conhece. Tabela de gravação e catálogo só o servidor confere. */
export function localPriceReasons(
  items: QuoteItem[],
  rules: PriceRules,
  isGestao: boolean,
): string[] {
  if (isGestao) return [];
  const reasons: string[] = [];
  if (rules.manualItem === 'pede_aprovacao' && items.some((i) => !i.product_id)) {
    reasons.push('item_manual');
  }
  const semCusto = items.some((i) =>
    i.personalizations?.some((p) => i.product_id && !((p.total_cost ?? 0) > 0)),
  );
  if (rules.engravingPrice === 'pede_aprovacao' && semCusto) reasons.push('gravacao_sem_custo');
  return reasons;
}

export class PriceApprovalRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PriceApprovalRequiredError';
  }
}

/** Recusa do banco ao gravar o orçamento: a que pede aprovação ganha tipo próprio. */
export function quoteSaveError(error: unknown, message: string): Error {
  if (typeof error === 'object' && error !== null && 'hint' in error) {
    const { hint } = error;
    if (hint === 'precisa_aprovacao' && 'message' in error && typeof error.message === 'string') {
      return new PriceApprovalRequiredError(error.message);
    }
  }
  return new Error(message);
}

/** O servidor recusou esta gravação porque ela precisa de aprovação. */
export function isPriceApprovalRequired(error: unknown): error is PriceApprovalRequiredError {
  return error instanceof PriceApprovalRequiredError;
}

/** A recusa vale para os itens que o servidor conferiu: mudou item, a tela volta a tentar. */
export interface PriceApprovalRefusal {
  message: string;
  items: QuoteItem[];
}

export function priceApprovalRefusal(gravacao: {
  error: unknown;
  variables?: { items: QuoteItem[] };
}): PriceApprovalRefusal | null {
  if (!isPriceApprovalRequired(gravacao.error) || !gravacao.variables) return null;
  return { message: gravacao.error.message, items: gravacao.variables.items };
}
