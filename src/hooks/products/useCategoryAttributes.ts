/** Atributos configuráveis de uma categoria (tabela category_attributes), somente leitura. */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CategoryAttribute {
  id: string;
  attribute_key: string;
  attribute_value: string | null;
  is_filterable: boolean;
}

export function useCategoryAttributes(categoryId: string | null | undefined) {
  return useQuery({
    queryKey: ['category-attributes', categoryId],
    queryFn: async (): Promise<CategoryAttribute[]> => {
      const { data, error } = await supabase
        .from('category_attributes')
        .select('id,attribute_key,attribute_value,is_filterable')
        .eq('category_id', categoryId ?? '')
        .order('display_order', { ascending: true })
        .order('attribute_key', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, is_filterable: r.is_filterable ?? false }));
    },
    enabled: !!categoryId,
    staleTime: 30 * 60 * 1000,
  });
}
