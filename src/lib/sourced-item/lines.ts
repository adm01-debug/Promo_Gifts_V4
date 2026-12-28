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
import { isOnRequest } from './item';
import type { SaveResult } from './types';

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

/** Completa os itens lidos do banco; sem isto a linha em confirmação sairia como zero. */
export async function hydrateSourcedItems(items: QuoteItem[]): Promise<void> {
  const rows = await fetchStoredSourcedFields(items.flatMap((i) => (i.id ? [i.id] : [])));
  for (const { id, ...fields } of rows) {
    const item = items.find((i) => i.id === id);
    if (item) Object.assign(item, fields);
  }
}

/** Devolve quantos pedidos falharam. Pedido respondido ou recusado não é repetido sozinho. */
export async function requestPendingQuotes(quoteId: string, items: QuoteItem[]): Promise<number> {
  const pending = items.filter(isOnRequest);
  if (pending.length === 0) return 0;
  const saved = await fetchSavedLines(quoteId);
  const lines = pending.flatMap((item) => {
    const row = saved.find((s) =>
      item.id ? s.id === item.id : s.product_sku === item.product_sku,
    );
    return row ? [{ item, lineId: row.id }] : [];
  });
  const requests = await fetchQuotationRequests(lines.map((l) => l.lineId));
  let failed = pending.length - lines.length;
  for (const { item, lineId } of lines) {
    const last = requests.get(lineId);
    if (last && !(last.status === 'aberta' && last.quantity !== item.quantity)) continue;
    try {
      await requestQuotation(lineId, item.quote_request ?? {});
    } catch {
      failed += 1;
    }
  }
  return failed;
}

/** Depois de gravar o orçamento. Falha aqui não desfaz o que foi salvo. */
export async function afterQuoteSaved(quoteId: string, items: QuoteItem[]): Promise<void> {
  let failed: number;
  try {
    failed = await requestPendingQuotes(quoteId, items);
  } catch {
    failed = 1;
  }
  if (failed > 0) {
    toast.warning('Orçamento salvo, mas o pedido de cotação não foi enviado.', {
      description: 'Abra o orçamento para edição e use "Pedir cotação" na linha do item.',
    });
  }
}
