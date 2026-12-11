import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/**
 * useProductAccessories — categorias de acessório/embalagem sugeridas para um produto.
 *
 * Lê `fn_get_product_accessories(p_product_id)`, que cruza a categoria do produto com as
 * regras ativas de `category_accessory_categories` (ex.: Canetas Metal -> "Escolha a embalagem
 * (opcional)"; Mochilas -> "Adicionar plaquinha personalizada em metal (opcional)").
 * A tabela só é legível por usuário logado (policy auth_read), por isso a consulta só roda
 * com sessão. Falha vira lista vazia + log: sugestão nunca quebra a página do produto.
 */
export interface ProductAccessory {
  accessory_category_id: string;
  accessory_category_name: string;
  relationship_type: string;
  display_label: string;
  is_required: boolean;
}

export const PRODUCT_ACCESSORIES_KEY = 'product-accessories';

export function useProductAccessories(productId: string | null | undefined) {
  const { user, rolesLoaded } = useAuth();

  return useQuery({
    queryKey: [PRODUCT_ACCESSORIES_KEY, productId ?? null] as const,
    enabled: !!productId && !!user && rolesLoaded,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
    queryFn: async (): Promise<ProductAccessory[]> => {
      const { data, error } = await supabase.rpc('fn_get_product_accessories', {
        p_product_id: productId!,
      });
      if (error) {
        logger.error('fn_get_product_accessories falhou', error);
        return [];
      }
      return data ?? [];
    },
  });
}
