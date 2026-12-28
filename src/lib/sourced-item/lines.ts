/** O que o orçamento faz com as linhas cotadas: recalcular, carregar e pedir cotação. */
import { toast } from 'sonner';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  fetchCanInformCost,
  fetchQuotationRequests,
  fetchSavedLines,
  fetchStoredCost,
  fetchStoredSourcedFields,
  requestQuotation,
  saveSourcedItem,
} from './api';
import { isOnRequest, pricingPatch, sourcedCopyFields } from './item';
import { toSourcedItemError } from './messages';
import type { SaveResult } from './types';

const REQUEST_FAILED = 'Compras ainda não recebeu o pedido.';

export interface RepriceContext {
  organizationId: string;
  userId: string;
}

/**
 * Sem valor de fornecedor: o banco usa a cotação de Compras ou a que a linha salva já tem.
 * Linha ainda não salva não tem as duas: quem está liberado reenvia o que ele mesmo informou.
 */
export async function repriceSourcedItem(
  item: QuoteItem,
  { organizationId, userId }: RepriceContext,
): Promise<SaveResult> {
  const base = { organizationId, name: item.product_name, quantity: item.quantity };
  const quoted = await saveSourcedItem({ ...base, quoteItemId: item.id });
  if (quoted.sourced_cost_id || !item.sourced_cost_id) return quoted;
  const stored = await fetchStoredCost(item.sourced_cost_id);
  if (stored?.source !== 'vendedor' || (await fetchCanInformCost()) !== true) return quoted;
  return saveSourcedItem({
    ...base,
    crmSupplierId: stored.crm_supplier_id,
    supplierName: stored.supplier_name,
    // O banco só aceita arquivo da pasta de quem está salvando.
    photoPath: stored.photo_path?.startsWith(`${userId}/`) ? stored.photo_path : null,
    note: stored.note,
    cost: {
      cost: stored.entered_cost,
      unit: stored.unit,
      piecesPerUnit: stored.pieces_per_unit,
      engravingIncluded: stored.engraving_included ?? false,
      freightIncluded: stored.freight_included ?? false,
      ipiIncluded: stored.ipi_included ?? false,
    },
  });
}

/**
 * Linha de um orçamento copiado: mesma cotação, com o valor conferido de novo pelo banco.
 * O `id` é o da linha original, para o banco reaproveitar a cotação dela.
 */
export async function sourcedCopy(
  item: QuoteItem,
  context: { organizationId: string | null; userId: string | null },
): Promise<Partial<QuoteItem>> {
  const { organizationId, userId } = context;
  if (!item.sourced_item_id || !organizationId || !userId) return sourcedCopyFields(item);
  const result = await repriceSourcedItem(item, { organizationId, userId });
  return { ...sourcedCopyFields(item), ...pricingPatch(result) };
}

/** Devolve o orçamento salvo depois de pedir as cotações que faltam. */
export const withPendingQuotes =
  (items: QuoteItem[]) =>
  async <T extends { id?: string }>(saved: T): Promise<T> => {
    if (saved.id) await afterQuoteSaved(saved.id, items);
    return saved;
  };

/** Completa os itens lidos do banco; sem isto a linha em confirmação sairia como zero. */
export async function hydrateSourcedItems(items: QuoteItem[]): Promise<void> {
  const rows = await fetchStoredSourcedFields(items.flatMap((i) => (i.id ? [i.id] : [])));
  for (const { id, ...fields } of rows) {
    const item = items.find((i) => i.id === id);
    if (item) Object.assign(item, fields);
  }
}

/** Devolve o motivo de cada pedido que falhou. Pedido respondido ou recusado não é repetido. */
export async function requestPendingQuotes(quoteId: string, items: QuoteItem[]): Promise<string[]> {
  const pending = items.filter(isOnRequest);
  if (pending.length === 0) return [];
  const saved = await fetchSavedLines(quoteId);
  const lines = pending.flatMap((item) => {
    const row = saved.find((s) =>
      item.id ? s.id === item.id : s.product_sku === item.product_sku,
    );
    return row ? [{ item, lineId: row.id }] : [];
  });
  const requests = await fetchQuotationRequests(lines.map((l) => l.lineId));
  const failures = pending.slice(lines.length).map(() => REQUEST_FAILED);
  for (const { item, lineId } of lines) {
    const last = requests.get(lineId);
    if (last && !(last.status === 'aberta' && last.quantity !== item.quantity)) continue;
    try {
      await requestQuotation(lineId, item.quote_request ?? {});
    } catch (error) {
      failures.push(toSourcedItemError(error, REQUEST_FAILED).message);
    }
  }
  return failures;
}

/** Depois de gravar o orçamento. Falha aqui não desfaz o que foi salvo. */
export async function afterQuoteSaved(quoteId: string, items: QuoteItem[]): Promise<void> {
  let failures: string[];
  try {
    failures = await requestPendingQuotes(quoteId, items);
  } catch (error) {
    failures = [toSourcedItemError(error, REQUEST_FAILED).message];
  }
  const [first] = failures;
  if (first) {
    toast.warning('Orçamento salvo, mas o pedido de cotação não foi enviado.', {
      description: `${first} Abra o orçamento para edição e use "Pedir cotação" na linha do item.`,
    });
  }
}
