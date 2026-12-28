/**
 * useQuotePublicPortal — dados do portal público de aprovação (/aprovar/:token).
 *
 * O cliente abre o link sem sessão; a leitura passa pela RPC SECURITY DEFINER
 * `get_quote_public_portal`, única fonte de dados do portal (a tabela
 * `quote_approval_tokens` não tem acesso anon). A resposta/assinatura vai por
 * `sign_quote_response`.
 *
 * Ambos devolvem `null`/falha fechada quando o token não existe, expirou ou já
 * foi respondido — o portal nunca mostra orçamento de link morto.
 */
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { assertQuoteStatusWritableInGifts } from '@/lib/quotes/champions-ownership';
import { callQuotesLifecycle } from '@/lib/quotes/quotesLifecycleCall';

export interface QuotePublicPortalToken {
  status: string;
  expires_at: string | null;
  client_name: string | null;
  responded_at: string | null;
  response: 'approved' | 'rejected' | null;
  response_notes: string | null;
  signer_name: string | null;
  signed_at: string | null;
}

export interface QuotePublicPortalQuote {
  quote_number: string | null;
  client_name: string | null;
  status: string;
  subtotal: number | null;
  discount_amount: number | null;
  shipping_cost: number | null;
  total: number | null;
  valid_until: string | null;
  payment_terms: string | null;
  notes: string | null;
}

export interface QuotePublicPortalItem {
  product_name: string | null;
  product_sku: string | null;
  color_name: string | null;
  size_code: string | null;
  quantity: number | null;
  unit_price: number | null;
  subtotal: number | null;
  has_personalization: boolean | null;
}

export interface QuotePublicPortalData {
  token: QuotePublicPortalToken;
  quote: QuotePublicPortalQuote;
  items: QuotePublicPortalItem[];
}

interface PortalState {
  data: QuotePublicPortalData | null;
  loading: boolean;
  /** Erro de transporte (rede/RPC) — não confundir com link inválido. */
  error: string | null;
  /** Token inexistente, expirado ou já respondido. */
  notFound: boolean;
}

const EMPTY: PortalState = { data: null, loading: false, error: null, notFound: false };

/**
 * Guard do retorno da RPC, que e `jsonb`. Checa a estrutura e os dois campos
 * obrigatorios do contrato (`token.status` e `quote.status`); os demais sao
 * anulaveis por contrato. Payload malformado cai em `notFound` em vez de
 * renderizar um portal pela metade.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isQuotePublicPortalData(value: unknown): value is QuotePublicPortalData {
  if (!isRecord(value)) return false;
  const temStatus = (v: unknown) => isRecord(v) && typeof v.status === 'string';
  return (
    temStatus(value.token) &&
    temStatus(value.quote) &&
    Array.isArray(value.items) &&
    value.items.every((i) => isRecord(i))
  );
}

export function useQuotePublicPortal(token: string | undefined) {
  const [state, setState] = useState<PortalState>({ ...EMPTY, loading: Boolean(token) });

  const reload = useCallback(async () => {
    if (!token) {
      setState({ ...EMPTY, notFound: true });
      return;
    }
    setState((prev) => ({ ...prev, loading: true, error: null }));
    const { data, error } = await supabase.rpc('get_quote_public_portal', { _token: token });
    if (error) {
      setState({ data: null, loading: false, error: error.message, notFound: false });
      return;
    }
    if (!data) {
      setState({ data: null, loading: false, error: null, notFound: true });
      return;
    }
    if (!isQuotePublicPortalData(data)) {
      setState({ data: null, loading: false, error: null, notFound: true });
      return;
    }
    setState({ data, loading: false, error: null, notFound: false });

    // Primeira abertura do link: alimenta o funil "Visualizado" do vendedor.
    // Fire-and-forget — o portal não depende dessa gravação para funcionar.
    void supabase.rpc('mark_quote_token_viewed', { _token: token });
  }, [token]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

export interface SignQuoteResponseInput {
  token: string;
  response: 'approved' | 'rejected';
  responseNotes?: string;
  signerName?: string;
  signerDocument?: string;
  signatureHash?: string;
}

/**
 * Grava a resposta (e a assinatura, quando houver) e devolve `false` quando o
 * token já foi usado/expirado — a RPC responde boolean, não lança.
 */
export async function signQuoteResponse(input: SignQuoteResponseInput): Promise<boolean> {
  // Decisão do dono (13/12/2026): resposta por clique não vale (RN-24: só por
  // e-mail corporativo, registrada no Promo Champions).
  assertQuoteStatusWritableInGifts(input.response);
  const { data, error } = await callQuotesLifecycle('sign_quote_response', {
    _token: input.token,
    _response: input.response,
    _response_notes: input.responseNotes ?? undefined,
    _signer_name: input.signerName ?? undefined,
    _signer_document: input.signerDocument ?? undefined,
    _signature_hash: input.signatureHash ?? undefined,
  });
<<<<<<< HEAD
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
=======
  if (error) throw new Error(error.message);
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
  return Boolean(data);
}

/** SHA-256 hex do traço assinado — vai como `signature_hash` para o banco. */
export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
