/**
 * useQuoteApprovalPublic — fluxo público de aprovação de orçamento (sem login).
 *
 * O cliente recebe o link /aprovacao/:token, vê número, valor e validade,
 * aprova ou recusa e o vendedor é notificado pelo trigger do banco.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import { assertQuoteStatusWritableInGifts } from '@/lib/quotes/champions-ownership';

export interface QuoteApprovalSummary {
  quote_number: string | null;
  client_name: string | null;
  total: number | null;
  quote_valid_until: string | null;
  status: string;
  response: 'approved' | 'rejected' | null;
  response_notes: string | null;
  responded_at: string | null;
  expires_at: string | null;
  seller_name: string | null;
}

function firstRow<T>(data: T | T[] | null | undefined): T | null {
  const rows: T[] = Array.isArray(data) ? data : data ? [data] : [];
  return rows[0] ?? null;
}

export function useQuoteApproval(token: string | undefined) {
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ['quote-approval-public', token],
    enabled: !!token,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await untypedRpc('get_quote_approval_summary', { _token: token });
      if (error) throw error;
      const summary = firstRow<QuoteApprovalSummary>(data);
      if (!summary) throw new Error('link_invalido');
      return summary;
    },
  });

  const viewMutation = useMutation({
    mutationFn: async () => {
      const { error } = await untypedRpc('mark_quote_approval_viewed', { _token: token });
      if (error) throw error;
    },
  });

  const respondMutation = useMutation({
    mutationFn: async (input: { response: 'approved' | 'rejected'; notes?: string }) => {
      // Decisão do dono (13/12/2026): resposta por clique desligada (RN-24).
      assertQuoteStatusWritableInGifts(input.response);
      if (!token) throw new Error('link_invalido');
      const { data, error } = await supabase.rpc('submit_quote_response', {
        _token: token,
        _response: input.response,
        _response_notes: input.notes ?? undefined,
      });
      if (error) throw error;
      if (!data) throw new Error('resposta_nao_registrada');
      // Avisa o Promo Champions FORA da transacao: se o webhook falhar, a resposta do
      // cliente ja esta gravada e nao pode ser desfeita por causa de rede.
      void supabase.functions
        .invoke('notify-quote-client-response', { body: { token } })
        .catch(() => undefined);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['quote-approval-public', token] });
    },
  });

  return {
    summary: summaryQuery.data ?? null,
    isLoading: summaryQuery.isLoading,
    error: summaryQuery.error,
    registerView: viewMutation.mutate,
    respond: respondMutation.mutateAsync,
    isResponding: respondMutation.isPending,
    responseError: respondMutation.error,
  };
}

/** Rótulos de erro do RPC traduzidos para a linguagem do cliente. */
export function describeApprovalError(error: Error | null): string {
  if (!error) return '';
  const msg = error.message ?? '';
  if (msg.includes('link_invalido') || msg.includes('no rows')) {
    return 'Este link de aprovação não existe ou foi cancelado. Peça um novo link ao seu vendedor.';
  }
  if (msg.includes('resposta_nao_registrada')) {
    return 'Não foi possível registrar agora: o link pode ter expirado ou já ter sido respondido.';
  }
  return 'Não foi possível carregar o orçamento. Tente novamente em instantes.';
}
