/** Paleta de cores de uma categoria (RPC get_category_colors; tabela category_colors). */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CategoryColor {
  color_group_id: string;
  color_group_name: string;
  color_hex: string;
  is_primary: boolean;
  variations_count: number;
}

export function useCategoryColors(categorySlug: string | null | undefined) {
  return useQuery({
    queryKey: ['category-colors', categorySlug],
    queryFn: async (): Promise<CategoryColor[]> => {
      const { data, error } = await supabase.rpc('get_category_colors', {
        p_category_slug: categorySlug ?? '',
      });
      if (error) throw error;
      return (data ?? []) as CategoryColor[];
    },
    enabled: !!categorySlug,
    staleTime: 30 * 60 * 1000,
  });
}
