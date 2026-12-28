/**
 * usePublicQuoteApproval — portal de aprovação de orçamento sem login.
 *
 * O cliente recebe um link `/aprovacao/:token` e, sem conta no sistema:
 *   1. lê a proposta (`get_quote_public_by_token`) — RPC anon-safe, sem PII do vendedor;
 *   2. assina eletronicamente (`sign_quote_public`) — imutável após o 1º registro;
 *   3. aprova ou rejeita (`submit_quote_response`) — RPC já existente.
 *
 * Regras de estado (espelham as GUARDs do banco):
 *  - token inválido/expirado → RPC devolve null → tela de link inválido;
 *  - `status !== 'active'` → proposta já respondida → modo somente leitura;
 *  - `signed_at != null` → assinatura registrada → não permite reassinar.
 */
import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { assertQuoteStatusWritableInGifts } from '@/lib/quotes/champions-ownership';
import { callQuotesLifecycle } from '@/lib/quotes/quotesLifecycleCall';

export interface PublicQuoteItem {
  id: string;
  product_sku: string | null;
  product_name: string;
  product_image_url: string | null;
  quantity: number;
  unit_price: number;
  discount_amount: number | null;
  subtotal: number;
  notes: string | null;
  has_personalization: boolean | null;
  mockup_urls: string[] | null;
}

export interface PublicQuoteToken {
  status: string | 'active' | 'expired' | 'responded';
  expires_at: string | null;
  client_name: string | null;
  viewed_at: string | null;
  responded_at: string | null;
  response: 'approved' | 'rejected' | null;
  response_notes: string | null;
  signer_name: string | null;
  signed_at: string | null;
}

export interface PublicQuote {
  id: string;
  quote_number: string;
  client_name: string;
  status: string;
  subtotal: number | null;
  discount_percentage: number | null;
  discount_amount: number | null;
  shipping_cost: number | null;
  tax_amount: number | null;
  total: number | null;
  valid_until: string | null;
  estimated_delivery_days: number | null;
  notes: string | null;
  payment_terms: string | null;
  delivery_terms: string | null;
  items: PublicQuoteItem[];
}

export interface PublicQuotePayload {
  token: PublicQuoteToken;
  quote: PublicQuote;
}

export const publicQuoteQueryKey = (token: string) => ['public-quote', token] as const;

export async function fetchPublicQuote(token: string): Promise<PublicQuotePayload | null> {
  const { data, error } = await untypedRpc('get_quote_public_by_token', { _token: token });
  if (error) throw error;
  const payload: PublicQuotePayload | null = data ?? null;
  return payload;
}

export function usePublicQuote(token: string | undefined) {
  return useQuery<PublicQuotePayload | null>({
    queryKey: publicQuoteQueryKey(token ?? ''),
    queryFn: () => fetchPublicQuote(token!),
    enabled: !!token,
    staleTime: 60 * 1000,
    retry: 1,
  });
}

/**
 * Registra a primeira visualização do cliente (viewed_at).
 *
 * A leitura é feita por `get_quote_public_by_token`, que é STABLE e por isso não
 * escreve nada. Sem este disparo o token nunca recebia viewed_at, e o badge
 * "Visualizado" e a etapa "Visualizado" do funil ficavam permanentemente em 0.
 * A RPC só grava quando viewed_at IS NULL, então reabrir o link é seguro.
 * Falha aqui nunca bloqueia o portal: a visualização é telemetria, não contrato.
 */
export function useMarkQuoteViewed(token: string | undefined, carregado: boolean) {
  const jaEnviado = useRef<string | null>(null);

  useEffect(() => {
    if (!token || !carregado) return;
    if (jaEnviado.current === token) return;
    jaEnviado.current = token;
    // `.then(undefined, ...)` porque untypedRpc devolve um builder do PostgREST,
    // que é thenable mas não expõe `.catch`.
    void untypedRpc('mark_quote_viewed', { _token: token }).then(undefined, () => {
      // Silencioso de propósito: o cliente não pode ver erro de telemetria.
    });
  }, [token, carregado]);
}

/** SHA-256 hex de token+nome+documento+timestamp — prova de integridade local. */
export async function buildSignatureHash(
  token: string,
  name: string,
  document: string,
): Promise<string> {
  const payload = `${token}|${name}|${document}|${new Date().toISOString()}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function useSignPublicQuote(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; document: string }) => {
      const hash = await buildSignatureHash(token, input.name, input.document);
      const { data, error } = await untypedRpc('sign_quote_public', {
        _token: token,
        _signer_name: input.name,
        _signer_document: input.document,
        _signature_hash: hash,
        _user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      });
      if (error) throw error;
      return data === true;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: publicQuoteQueryKey(token) }),
  });
}

export function useRespondPublicQuote(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { response: 'approved' | 'rejected'; notes?: string }) => {
      // Decisão do dono (13/12/2026): resposta por clique desligada (RN-24).
      assertQuoteStatusWritableInGifts(input.response);
      const { data, error } = await callQuotesLifecycle('submit_quote_response', {
        _token: token,
        _response: input.response,
        _response_notes: input.notes ?? null,
      });
<<<<<<< HEAD
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
=======
      if (error) throw new Error(error.message);
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
      return data === true;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: publicQuoteQueryKey(token) }),
  });
}
