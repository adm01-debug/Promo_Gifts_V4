/**
 * Porta para as ações de orçamento que rodam no servidor (edge `quotes-lifecycle`).
 *
 * As rotinas do banco são só do servidor; a edge tira a pessoa da sessão e o banco
 * confere dono, equipe e papel em nome dela. Nada de vendedor ou empresa no corpo.
 */
import { z } from 'zod';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';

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

const respostaSchema = z.object({
  data: z.unknown(),
  error: z.object({ code: z.string().optional(), message: z.string().optional() }).nullish(),
});

/**
 * Chama a ação e devolve o mesmo formato de `supabase.rpc()`.
 * Falha de rede/HTTP vira `error.message`, nunca exceção silenciosa.
 */
export async function callQuotesLifecycle(
  op: QuotesLifecycleOp,
  params: Record<string, unknown>,
): Promise<QuotesLifecycleResult> {
  const { data, error } = await invokeEdge<unknown>('quotes-lifecycle', {
    body: { op, params },
    op: `quotes-lifecycle.${op}`,
    // São escritas e a edge não deduplica: repetir sozinho poderia gravar duas vezes.
    maxRetries: 1,
  });
  if (error) {
    return { data: null, error: { message: error.message, code: 'edge_invoke_failed' } };
  }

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
}
