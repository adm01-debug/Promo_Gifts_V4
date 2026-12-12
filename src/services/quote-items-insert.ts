import { supabase } from '@/integrations/supabase/client';
import { type QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  buildItemsInsertPayload,
  filterPersistableQuoteItems,
  buildPersonalizationsInsertPayload,
  round2,
} from '@/hooks/quotes/quoteHelpers';

/**
 * Insere os itens do orçamento e, para cada item, suas personalizações.
 * Extraído de quoteService sem mudança de comportamento (o arquivo passava do
 * limite de tamanho).
 */
export async function insertItemsWithPersonalizations(items: QuoteItem[], quoteId: string) {
  const validItems = filterPersistableQuoteItems(items);
  if (validItems.length === 0) return;

  const itemsPayload = buildItemsInsertPayload(validItems, quoteId).map((item) => ({
    ...item,
    product_name: item.product_name?.trim().slice(0, 255),
    unit_price: round2(item.unit_price),
    notes: item.notes?.trim().slice(0, 1000),
  }));

  const { data: insertedItems, error: itemsErr } = await supabase
    .from('quote_items')
    .insert(itemsPayload)
    .select('id');

  if (itemsErr) throw itemsErr;

  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const insertedItem = insertedItems?.[i];
    if (item.personalizations?.length && insertedItem) {
      const persPayload = buildPersonalizationsInsertPayload(
        item.personalizations,
        insertedItem.id,
      );
      const insertPersonalizationsResult = await supabase
        .from('quote_item_personalizations')
        .insert(persPayload);
      const { error } = insertPersonalizationsResult;

      if (error) {
        const enrichedError = Object.assign(error, {
          context: {
            quoteId,
            quoteItemId: insertedItem.id,
            personalizationsCount: persPayload.length,
          },
          message: `Falha ao inserir personalizações do item ${insertedItem.id} no orçamento ${quoteId}: ${error.message}`,
        });

        throw enrichedError;
      }
    }
  }
}
