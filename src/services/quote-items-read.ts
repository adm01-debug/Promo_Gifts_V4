/**
 * O que acompanha cada item lido do orçamento: personalizações e gravação do
 * fornecedor. Fora do quoteService, que está no limite de tamanho.
 */
import { supabase } from '@/integrations/supabase/client';
import { fetchStoredItemEngraving } from '@/lib/engraving-supply/api';

export async function fetchQuoteItemDetails(itemIds: string[]) {
  let personalizations: Array<Record<string, unknown>> = [];
  if (itemIds.length > 0) {
    const { data, error } = await supabase
      .from('quote_item_personalizations')
      .select(
        'id,quote_item_id,technique_id,technique_name,colors_count,positions_count,area_cm2,width_cm,height_cm,location_code,location_name,notes,personalized_quantity,unit_cost,setup_cost,total_cost,created_at,updated_at',
      )
      .in('quote_item_id', itemIds);
    if (error) throw error;
    personalizations = data || [];
  }
  // Sem as colunas no banco, volta vazio e o item fica como sempre foi.
  const engraving = await fetchStoredItemEngraving(itemIds);
  return { personalizations, engraving };
}
