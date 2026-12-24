/**
 * Quantidade mínima por categoria (`category_attributes`, attribute_key = 'min_quantity').
 * É um aviso comercial, não um bloqueio.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Converte o texto guardado em attribute_value em inteiro > 0, ou null se inválido. */
export function parseMinQuantity(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number.parseInt(value.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function useCategoryMinQuantity(categoryId: string | null | undefined) {
  return useQuery({
    queryKey: ['category-min-quantity', categoryId],
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await supabase
        .from('category_attributes')
        .select('attribute_value')
        .eq('category_id', categoryId ?? '')
        .eq('attribute_key', 'min_quantity')
        .maybeSingle();
      if (error) throw error;
      return parseMinQuantity(data?.attribute_value);
    },
    enabled: !!categoryId,
    staleTime: 30 * 60 * 1000,
  });
}
