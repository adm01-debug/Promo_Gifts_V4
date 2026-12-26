/**
 * Envio do orçamento ao cliente (`enviar_orcamento_ao_cliente`): registra o
 * envio por canal, marca como enviado e avisa o Champions com a cadência
 * escolhida, tudo na mesma transação.
 */
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { invokeEdge, newIdempotencyKey } from '@/lib/edge/safeInvokeCall';
import { sanitizeMessage } from '@/lib/security/sanitize-message';

export type SendChannel = 'email' | 'whatsapp';

export interface Cadence {
  id: string;
  nome: string;
  descricao: string | null;
  passos: number;
}

export interface SendQuoteInput {
  quoteId: string;
  channels: SendChannel[];
  cadence?: Pick<Cadence, 'id' | 'nome'> | null;
  /** Validade menor que a do orçamento (yyyy-MM-dd). O banco recusa aumento. */
  validUntil?: string | null;
}

const sendResultSchema = z.object({
  ok: z.boolean(),
  aviso_champions: z.enum(['guardado', 'publicado', 'sem_empresa']).optional(),
});
export type SendQuoteResult = z.infer<typeof sendResultSchema>;

/** `simulate`: roda as travas do banco (validade, mínimo, desconto) sem gravar nada. */
export async function sendQuoteToClient(
  { quoteId, channels, cadence, validUntil }: SendQuoteInput,
  simulate = false,
): Promise<SendQuoteResult> {
  const { data, error } = await supabase.rpc('enviar_orcamento_ao_cliente', {
    p_quote_id: quoteId,
    p_canais: channels,
    p_cadencia_id: cadence?.id,
    p_cadencia_nome: cadence?.nome,
    p_validade: validUntil ?? undefined,
    p_simular: simulate,
  });
  if (error) {
    throw new Error(
      sanitizeMessage(error, { fallback: 'Não foi possível registrar o envio. Tente novamente.' }),
    );
  }
  return sendResultSchema.parse(data);
}

/** Espelha o orçamento completo no Champions, onde o follow-up acontece. */
export async function mirrorQuoteToChampions(quoteId: string): Promise<boolean> {
  const { data, error } = await invokeEdge<{ ok?: boolean }>('quote-sync-promo-champions', {
    idempotencyKey: newIdempotencyKey(),
    body: { quote_id: quoteId },
  });
  return !error && data?.ok !== false;
}

/** Cadências ativas no Champions. Erro = a tela oferece só a padrão. */
export function useChampionsCadences(enabled: boolean) {
  return useQuery({
    queryKey: ['champions-cadences'],
    enabled,
    retry: false,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Cadence[]> => {
      const { data, error } = await invokeEdge<{ cadencias?: Cadence[] }>('champions-cadencias', {
        body: {},
      });
      if (error) throw new Error(error.message);
      return data?.cadencias ?? [];
    },
  });
}
