import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { CHAVE_CONFIG_NOMES, lerPainelDeNomes } from '@/lib/ai/nomes-automaticos';
import { isMissingInDatabase } from '@/lib/sourced-item/api';
import { untypedRpc } from '@/lib/supabase-untyped';

export const AI_NOMES_QUERY_KEY = ['ai-nomes-automaticos'] as const;

/** `null` = o banco ainda não tem esta parte. */
export function useAiNomesAutomaticos() {
  return useQuery({
    queryKey: AI_NOMES_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await untypedRpc('fn_nomes_painel', { p_ultimos: 10 });
      if (error) {
        if (isMissingInDatabase(error)) return null;
        throw new Error(error.message);
      }
      return lerPainelDeNomes(data);
    },
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
  });
}

export function useLigarNomesAutomaticos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ligado: boolean) => {
      // Relê antes de gravar para não apagar o lote e as categorias de fora.
      const atual = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', CHAVE_CONFIG_NOMES)
        .maybeSingle();
      if (atual.error) throw atual.error;
      const valor = atual.data?.value;
      const base =
        typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? valor : {};
      const { error } = await supabase.from('system_settings').upsert(
        {
          key: CHAVE_CONFIG_NOMES,
          value: { ...base, ligado },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AI_NOMES_QUERY_KEY }),
  });
}

export function useDesfazerNomeAutomatico() {
  const queryClient = useQueryClient();
  return useMutation({
    /** Devolve `false` quando o nome já tinha sido mudado por outro caminho. */
    mutationFn: async (productId: string) => {
      const { data, error } = await untypedRpc('fn_nomes_desfazer', { p_product_id: productId });
      if (error) throw new Error(error.message);
      return typeof data === 'object' && data !== null && Reflect.get(data, 'desfeitos') === 1;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: AI_NOMES_QUERY_KEY }),
  });
}
