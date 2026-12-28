/**
 * Porta para as ações de orçamento que rodam no servidor (edge `quotes-lifecycle`).
 *
 * As rotinas do banco são só do servidor; a edge tira a pessoa da sessão e o banco
 * confere dono, equipe e papel em nome dela. Nada de vendedor ou empresa no corpo.
 */
<<<<<<< HEAD
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
=======
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)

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

<<<<<<< HEAD
interface Resposta<T> {
  data?: T | null;
  error?: { code?: string; message?: string } | null;
}
=======
const respostaSchema = z.object({
  data: z.unknown(),
  error: z.object({ code: z.string().optional(), message: z.string().optional() }).nullish(),
});
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)

/**
 * Chama a ação e devolve o mesmo formato de `supabase.rpc()`.
 * Falha de rede/HTTP vira `error.message`, nunca exceção silenciosa.
 */
export async function callQuotesLifecycle(
  op: QuotesLifecycleOp,
  params: Record<string, unknown>,
<<<<<<< HEAD
): Promise<QuotesLifecycleResult<T>> {
  const { data, error } = await invokeEdge<Resposta<T>>('quotes-lifecycle', {
=======
): Promise<QuotesLifecycleResult> {
  const { data, error } = await supabase.functions.invoke('quotes-lifecycle', {
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
    body: { op, params },
    op: `quotes-lifecycle.${op}`,
    // São escritas e a edge não deduplica: repetir sozinho poderia gravar duas vezes.
    maxRetries: 1,
  });
  if (error) {
    return { data: null, error: { message: error.message, code: 'edge_invoke_failed' } };
  }

<<<<<<< HEAD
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
=======
  const resposta = respostaSchema.safeParse(data);
  if (!resposta.success) {
    return {
      data: null,
      error: { message: 'Resposta inesperada do servidor', code: 'invalid_response' },
    };
  }
  if (resposta.data.error) {
    const { code, message } = resposta.data.error;
    return { data: null, error: { message: message ?? 'Falha ao executar a ação', code } };
  }
  return { data: resposta.data.data ?? null, error: null };
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
}
