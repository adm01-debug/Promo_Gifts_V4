import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ProductProperty {
  code: string;
  name: string;
  category: string | null;
  value: string | null;
  iconCode: string | null;
  isThermal: boolean;
}

export const productPropertiesQueryKey = (productId: string | undefined) =>
  ['product-properties', productId] as const;

/**
 * Propriedades normalizadas do produto (RPC `fn_get_product_properties`, SECURITY INVOKER;
 * `authenticated` lê tudo e `anon` lê produtos ativos pela RLS de `product_properties`).
 */
export function useProductProperties(productId: string | undefined) {
  return useQuery({
    queryKey: productPropertiesQueryKey(productId),
    enabled: !!productId,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<ProductProperty[]> => {
      const { data, error } = await supabase.rpc('fn_get_product_properties', {
        p_product_id: productId!,
      });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        code: r.property_code,
        name: r.property_name,
        category: r.property_category,
        value: r.property_value,
        iconCode: r.icon_code,
        isThermal: r.is_thermal,
      }));
    },
  });
}
