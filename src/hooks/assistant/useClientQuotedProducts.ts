import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import type { JaOrcado } from '@/lib/assistant/buildReason';

const EMPTY = new Map<string, JaOrcado>();

/**
 * Produtos que já entraram em orçamento do cliente, para o motivo do Encaixe.
 * Falha na leitura só tira o histórico da frase; a recomendação continua.
 */
export function useClientQuotedProducts(clientId: string | undefined): Map<string, JaOrcado> {
  const { data } = useQuery({
    queryKey: ['sales-assistant-quoted-products', clientId],
    enabled: !!clientId,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('get_client_top_products', {
        _client_id: clientId ?? '',
        _limit: 200,
      });
      if (error) {
        logger.warn('[useClientQuotedProducts] histórico indisponível', error);
        return EMPTY;
      }
      return new Map<string, JaOrcado>(
        (rows ?? []).flatMap((row) =>
          row.product_id
            ? [[row.product_id, { vezes: Number(row.occurrences), ultimaEm: row.last_quoted_at ?? null }]]
            : [],
        ),
      );
    },
  });
  return data ?? EMPTY;
}
