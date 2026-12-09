/** Acessórios/embalagens sugeridos para um produto (RPC fn_get_product_accessories). */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ProductAccessory {
  accessory_category_id: string;
  accessory_category_name: string;
  display_label: string;
  is_required: boolean;
  relationship_type: string;
}

export const RELATIONSHIP_LABELS: Record<string, string> = {
  accessory: 'Acessório',
  packaging: 'Embalagem',
  complement: 'Complemento',
  upsell: 'Upgrade',
  cross_sell: 'Venda cruzada',
};

export function useProductAccessories(productId: string | null | undefined) {
  return useQuery({
    queryKey: ['product-accessories', productId],
    queryFn: async (): Promise<ProductAccessory[]> => {
      const { data, error } = await supabase.rpc('fn_get_product_accessories', {
        p_product_id: productId ?? '',
      });
      if (error) throw error;
      return (data ?? []) as ProductAccessory[];
    },
    enabled: !!productId,
    staleTime: 30 * 60 * 1000,
  });
}
