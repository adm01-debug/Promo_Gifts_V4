/** Nomes dos vendedores da empresa, para a gestão comercial (sem e-mail nem telefone). */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export function useQuoteSellers(enabled: boolean) {
  return useQuery({
    queryKey: ['quote-sellers'],
    enabled,
    retry: 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('quote_vendedores');
      if (error) throw error;
      return data ?? [];
    },
  });
}
