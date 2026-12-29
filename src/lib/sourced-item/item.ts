/** Regras puras da linha de item cotado: montagem, valor na tela e o que vai para o banco. */
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import type { QuoteRequestData, SaveResult } from './types';

export const ON_REQUEST_LABEL = 'valor em confirmação';

type SourcedLine = Pick<QuoteItem, 'price_status' | 'sourced_item_id'>;

export const isSourcedItem = (item: SourcedLine): boolean => !!item.sourced_item_id;

export const isOnRequest = (item: SourcedLine): boolean =>
  isSourcedItem(item) && item.price_status === 'a_confirmar';

/** Valor de uma linha na tela: item em confirmação nunca aparece como zero. */
export function lineAmount(
  item: SourcedLine,
  value: number,
  format: (value: number) => string,
): string {
  return isOnRequest(item) ? ON_REQUEST_LABEL : format(value);
}

/** Aviso ao lado do total; `null` quando não há item em confirmação. */
export function pendingTotalNote(pending: number): string | null {
  if (pending <= 0) return null;
  return pending === 1 ? 'sem o item em confirmação' : 'sem os itens em confirmação';
}

/** Total ao cliente: se tudo está em confirmação, não há número a mostrar. */
export function clientTotal(
  items: SourcedLine[],
  total: number,
  format: (value: number) => string,
): { note: string | null; value: string } {
  const pending = items.filter(isOnRequest).length;
  if (pending > 0 && pending === items.length) return { note: null, value: ON_REQUEST_LABEL };
  return { note: pendingTotalNote(pending), value: format(total) };
}

/**
 * Referência da linha. O banco casa linha ainda sem id por produto, código, cor, tamanho e kit:
 * sem um código próprio, dois itens cotados ficariam iguais.
 */
export function newLineReference(): string {
  return `IT-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function buildSourcedQuoteItem(
  result: SaveResult,
  quantity: number,
  request: QuoteRequestData,
): QuoteItem {
  return {
    product_id: '',
    product_name: result.name,
    product_sku: newLineReference(),
    color_name: 'Única',
    quantity,
    ...pricingPatch(result),
    sourced_item_id: result.sourced_item_id,
    quote_request: request,
  };
}

export function pricingPatch(
  result: SaveResult,
): Pick<QuoteItem, 'price_status' | 'sourced_cost_id' | 'unit_price'> {
  const firm = result.price_status === 'firme' && typeof result.unit_price === 'number';
  return {
    price_status: firm ? 'firme' : 'a_confirmar',
    sourced_cost_id: result.sourced_cost_id ?? null,
    unit_price: firm ? (result.unit_price ?? 0) : 0,
  };
}

/** Campos da linha nas RPCs do orçamento. Item de catálogo não manda nada novo. */
export function sourcedPayload(item: QuoteItem) {
  if (!item.sourced_item_id) return {};
  return {
    product_id: null,
    sourced_item_id: item.sourced_item_id,
    sourced_cost_id: item.sourced_cost_id ?? null,
  };
}

/** Campos que a cópia de um orçamento precisa levar. */
export function sourcedCopyFields(item: QuoteItem) {
  if (!item.sourced_item_id) return {};
  return {
    sourced_item_id: item.sourced_item_id,
    sourced_cost_id: item.sourced_cost_id ?? null,
    price_status: item.price_status ?? null,
    product_sku: newLineReference(),
  };
}
