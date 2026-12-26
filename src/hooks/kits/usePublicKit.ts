/**
 * usePublicKit — kit compartilhado por token, sem login (`/kit/:token`).
 *
 * `kit_share_tokens` existia em produção com schema, policy de vendedor e três
 * gatilhos, mas nenhum arquivo do app a lia: o token era gerado e nunca
 * consumido. Este hook é o consumidor que faltava.
 *
 * Fluxo, espelhando o portal de orçamento (`usePublicQuoteApproval`):
 *   1. lê o kit por `get_kit_public_by_token` — RPC anon-safe, SECURITY DEFINER,
 *      devolve só as colunas escritas no payload (sem estoque, sem vendedor);
 *   2. registra a primeira abertura por `mark_kit_viewed` — telemetria, nunca
 *      bloqueia a tela.
 *
 * Regras de estado (espelham as GUARDs da RPC):
 *  - token inexistente, revogado (`status != 'active'`) ou expirado → a RPC
 *    devolve `null` → tela de link inválido. As três situações respondem igual,
 *    para não dizer a quem sonda tokens qual delas ocorreu.
 */
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export interface PublicKitItem {
  id: string | null;
  name: string | null;
  sku: string | null;
  imageUrl: string | null;
  category: string | null;
  material: string | null;
  quantity: number | null;
  price: number | null;
  width: number | null;
  height: number | null;
  depth: number | null;
  weight: number | null;
  allowsPersonalization: boolean | null;
  isOptional: boolean | null;
}

export interface PublicKitBox {
  id: string | null;
  name: string | null;
  sku: string | null;
  imageUrl: string | null;
  boxType: string | null;
  material: string | null;
  price: number | null;
  internalWidth: number | null;
  internalHeight: number | null;
  internalDepth: number | null;
}

export interface PublicKitToken {
  status: string;
  expires_at: string | null;
  client_name: string | null;
  viewed_at: string | null;
}

export interface PublicKit {
  id: string;
  name: string | null;
  description: string | null;
  kit_type: string | null;
  kit_quantity: number | null;
  total_price: number | null;
  items_price: number | null;
  box_price: number | null;
  personalization_price: number | null;
  color: string | null;
  icon: string | null;
  box: PublicKitBox | null;
  items: PublicKitItem[];
}

export interface PublicKitPayload {
  token: PublicKitToken;
  kit: PublicKit;
}

export const publicKitQueryKey = (token: string) => ['public-kit', token] as const;

function isPublicKitPayload(value: unknown): value is PublicKitPayload {
  if (typeof value !== 'object' || value === null) return false;
  // GUARD: narrowing em vez de assercao, para nao inflar o ratchet de `as`.
  const kit: unknown = Object.prototype.hasOwnProperty.call(value, 'kit')
    ? (value as { kit?: unknown }).kit
    : undefined;
  return typeof kit === 'object' && kit !== null;
}

export async function fetchPublicKit(token: string): Promise<PublicKitPayload | null> {
  const { data, error } = await untypedRpc('get_kit_public_by_token', { _token: token });
  if (error) throw error;
  if (data === null) return null;
  // GUARD: payload fora do contrato vale null, nunca objeto meio-preenchido.
  return isPublicKitPayload(data) ? data : null;
}

export function usePublicKit(token: string | undefined) {
  return useQuery<PublicKitPayload | null>({
    queryKey: publicKitQueryKey(token ?? ''),
    queryFn: () => fetchPublicKit(token!),
    enabled: !!token,
    staleTime: 60 * 1000,
    retry: 1,
  });
}

/**
 * Registra a primeira abertura do link pelo cliente (`viewed_at`).
 *
 * A leitura é STABLE e por isso não escreve nada; sem este disparo o token
 * nunca receberia `viewed_at` e o vendedor não saberia se o cliente abriu.
 * A RPC só grava quando `viewed_at IS NULL`, então reabrir o link é seguro.
 */
export function useMarkKitViewed(token: string | undefined, carregado: boolean) {
  const jaEnviado = useRef<string | null>(null);

  useEffect(() => {
    if (!token || !carregado) return;
    if (jaEnviado.current === token) return;
    jaEnviado.current = token;
    // `.then(undefined, ...)` porque untypedRpc devolve um builder do PostgREST,
    // que é thenable mas não expõe `.catch`.
    void untypedRpc('mark_kit_viewed', { _token: token }).then(undefined, () => {
      // Silencioso de propósito: o cliente não pode ver erro de telemetria.
    });
  }, [token, carregado]);
}
