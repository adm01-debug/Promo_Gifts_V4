/**
 * Leitura e gravação do prazo (`prazo_dias`) das faixas de preço de gravação,
 * a mesma coluna que o prazo de produção do orçamento consulta.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { FREIGHT_QUERY_KEYS } from '@/hooks/freight/keys';
import type { LeadTimeBandRow } from '@/lib/lead-time/tableLeadTimes';
import { sanitizeError } from '@/lib/security/sanitize-error';

const QUERY_KEY = ['engraving-lead-times'] as const;
/** Teto de linhas por resposta do PostgREST. */
const PAGE = 1000;

async function fetchBands(): Promise<LeadTimeBandRow[]> {
  const rows: LeadTimeBandRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('tabela_preco_gravacao_oficial_faixa')
      .select('id, tabela_preco_gravacao_id, quantidade_minima, quantidade_maxima, prazo_dias')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      rows.push({
        id: row.id,
        tableId: row.tabela_preco_gravacao_id,
        minQuantity: row.quantidade_minima,
        maxQuantity: row.quantidade_maxima,
        days: row.prazo_dias,
      });
    }
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

export interface LeadTimeChange {
  ids: string[];
  days: number | null;
}

export function useEngravingLeadTimes() {
  const queryClient = useQueryClient();
  const bands = useQuery({ queryKey: QUERY_KEY, queryFn: fetchBands, staleTime: 60_000 });

  const save = useMutation({
    mutationFn: async (changes: LeadTimeChange[]) => {
      for (const change of changes) {
        const { data, error } = await supabase
          .from('tabela_preco_gravacao_oficial_faixa')
          .update({ prazo_dias: change.days })
          .in('id', change.ids)
          .select('id');
        if (error) throw error;
        if (data?.length !== change.ids.length) {
          throw new Error('Nem todas as faixas foram gravadas: confira a sua permissão.');
        }
      }
    },
    onSuccess: () => toast.success('Prazo salvo'),
    onError: (error) =>
      toast.error('Não foi possível salvar o prazo', { description: sanitizeError(error) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: FREIGHT_QUERY_KEYS.productionLeadTime.all });
    },
  });

  return { bands, save };
}
