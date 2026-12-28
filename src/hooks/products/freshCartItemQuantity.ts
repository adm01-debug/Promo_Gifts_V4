import { supabase } from '@/integrations/supabase/client';

/**
 * Quantidade do item como está no banco. Quem vai apagar a origem (mover com mesclagem)
 * não pode somar a quantidade do cache: outra aba ou uma escrita em debounce ainda em voo
 * deixariam unidades para trás.
 */
export async function freshCartItemQuantity(itemId: string): Promise<number> {
  const { data, error } = await supabase
    .from('seller_cart_items')
    .select('quantity')
    .eq('id', itemId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Item não encontrado');
  return data.quantity;
}
