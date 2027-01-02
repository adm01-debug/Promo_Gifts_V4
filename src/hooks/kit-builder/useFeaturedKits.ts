/**
 * Kits em destaque (kit_template_featured): ids na ordem escolhida pelo administrador.
 * A gravação é só pela função set_kit_templates_featured (lista inteira).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const QUERY_KEY = ['kit-templates-featured'] as const;

export function useFeaturedKitIds() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('kit_template_featured')
        .select('template_id')
        .order('position', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row) => row.template_id);
    },
    staleTime: 60_000,
  });
}

export function useSaveFeaturedKits() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, expected }: { ids: string[]; expected: string[] }) => {
      const { error } = await supabase.rpc('set_kit_templates_featured', {
        p_template_ids: ids,
        p_expected_ids: expected,
      });
      if (error) throw error;
    },
    onSuccess: async (_data, { ids }) => {
      queryClient.setQueryData(QUERY_KEY, ids);
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}
