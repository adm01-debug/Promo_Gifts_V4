/**
 * Porta para as ações de orçamento que rodam no servidor (edge `quotes-lifecycle`).
 *
 * As rotinas do banco são só do servidor; a edge tira a pessoa da sessão e o banco
 * confere dono, equipe e papel em nome dela. Nada de vendedor ou empresa no corpo.
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';

export type QuotesLifecycleOp =
  | 'convert_quote_to_order'
  | 'create_quote_approval_link'
  | 'sign_quote_response'
  | 'submit_quote_response';

/** Erro no formato que os chamadores já tratam (`{ message, code }`). */
export interface QuotesLifecycleError {
  message: string;
  code?: string;
}

export interface QuotesLifecycleResult {
  /** Retorno do banco sem tipo: quem chama confere o formato. */
  data: unknown;
  error: QuotesLifecycleError | null;
}

interface Resposta<T> {
  data?: T | null;
  error?: { code?: string; message?: string } | null;
}

/**
 * Chama a ação e devolve o mesmo formato de `supabase.rpc()`.
 * Falha de rede/HTTP vira `error.message`, nunca exceção silenciosa.
 */
export async function callQuotesLifecycle(
  op: QuotesLifecycleOp,
  params: Record<string, unknown>,
): Promise<QuotesLifecycleResult> {
  const { data, error } = await supabase.functions.invoke('quotes-lifecycle', {
    body: { op, params },
    op: `quotes-lifecycle.${op}`,
  });
  if (error) {
    return { data: null, error: { message: error.message, code: 'edge_invoke_failed' } };
  }

  const resposta: Resposta<T> = data ?? {};
  if (resposta.error) {
    return {
      data: null,
      error: {
        message: resposta.error.message ?? 'Falha ao executar a ação',
        code: resposta.error.code,
      },
    };
  }
  return { data: resposta.data ?? null, error: null };
}
