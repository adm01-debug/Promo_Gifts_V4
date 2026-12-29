/**
 * Porta para as RPCs de orçamento que o navegador NÃO pode executar direto.
 *
 * `convert_quote_to_order`, `create_quote_approval_link`, `sign_quote_response` e
 * `submit_quote_response` têm EXECUTE só para `service_role` no baseline de grants.
 * Chamadas de `src/` rodam como `authenticated` e voltavam `permission denied` —
 * ou seja, conversão em pedido, link de aprovação e resposta do cliente estavam
 * quebradas na interface.
 *
 * Aqui a chamada sai pela edge `quotes-lifecycle`, que guarda a credencial de
 * serviço no servidor e mantém a autorização: JWT obrigatório nas ações do
 * vendedor (as RPCs ainda revalidam dono/gestão) e token de aprovação no portal.
 */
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

export interface QuotesLifecycleResult<T> {
  data: T | null;
  error: QuotesLifecycleError | null;
}

interface Resposta<T> {
  data?: T | null;
  error?: { code?: string; message?: string } | null;
}

/**
 * Chama a RPC pela edge e devolve o mesmo formato de `supabase.rpc()`.
 * Falha de rede/HTTP vira `error.message`, nunca exceção silenciosa.
 */
export async function callQuotesLifecycle<T>(
  op: QuotesLifecycleOp,
  params: Record<string, unknown>,
): Promise<QuotesLifecycleResult<T>> {
  const { data, error } = await invokeEdge<Resposta<T>>('quotes-lifecycle', {
    body: { op, params },
    op: `quotes-lifecycle.${op}`,
    // São escritas e a edge não deduplica: repetir sozinho poderia gravar duas vezes.
    maxRetries: 1,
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
