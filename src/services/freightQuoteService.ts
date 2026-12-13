/**
 * Cotação de frete Promo -> Loggi (etapas 81 e 82 do plano de frete).
 *
 * O pedido sai no formato de `docs/frete/contrato-cotacao-loggi.md` e a
 * resposta é validada contra o mesmo contrato antes de chegar na tela: sem
 * isso, uma mudança de formato no lado Loggi viraria preço `undefined` na
 * tabela de opções.
 *
 * Nada aqui lança: falha de rede, 4xx e contrato viram `status: 'failed'` com
 * um motivo que a tela sabe traduzir. O motivo é o mesmo vocabulário de
 * `QUOTE_ERROR_CODES`, mais `network` para o que não chegou na transportadora.
 */
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { zodValidator } from '@/lib/edge/zodValidator';
import {
  quoteRequestSchema,
  quoteResponseSchema,
  type QuoteRequest,
  type QuoteResponse,
} from '@/lib/freight';

export type FreightQuoteFailureReason =
  'carrier_error' | 'carrier_timeout' | 'invalid_request' | 'network' | 'rate_limited' | 'unauthorized';

export interface FreightQuoteFailure {
  reason: FreightQuoteFailureReason;
  message: string;
}

export type FreightQuoteOutcome =
  { status: 'failed'; failure: FreightQuoteFailure } | { status: 'ok'; response: QuoteResponse };

/** Mensagem segura para exibir quando o corpo do erro não traz uma melhor. */
const MENSAGENS: Record<FreightQuoteFailureReason, string> = {
  invalid_request: 'A cotação foi recusada: os dados enviados não estão no formato esperado.',
  unauthorized: 'Cotação indisponível agora: a integração com a transportadora recusou a chave.',
  rate_limited: 'Muitas cotações em pouco tempo. Espere alguns segundos e tente de novo.',
  carrier_error: 'A transportadora não devolveu opções de frete. Informe o frete manualmente.',
  carrier_timeout: 'A transportadora não respondeu a tempo. Informe o frete manualmente.',
  network: 'Não foi possível falar com o serviço de cotação. Tente de novo em instantes.',
};

/** Status HTTP do contrato -> motivo. Fora da tabela é falha de transporte. */
const POR_STATUS: Record<number, FreightQuoteFailureReason> = {
  400: 'invalid_request',
  401: 'unauthorized',
  429: 'rate_limited',
  502: 'carrier_error',
  504: 'carrier_timeout',
};

export function motivoDoStatus(status: number | undefined): FreightQuoteFailureReason {
  if (status === undefined) return 'network';
  return POR_STATUS[status] ?? 'network';
}

/** O contrato manda `{ error, message }` no corpo; só aproveita texto curto e útil. */
function mensagemDoCorpo(body: unknown, reason: FreightQuoteFailureReason): string {
  const texto =
    typeof body === 'object' && body !== null && typeof (body as { message?: unknown }).message === 'string'
      ? ((body as { message: string }).message ?? '').trim()
      : '';
  return texto.length > 0 && texto.length <= 200 ? texto : MENSAGENS[reason];
}

export function failureDoErro(
  erro: { status?: number; message?: string } | null,
  body: unknown,
): FreightQuoteFailure {
  const reason = motivoDoStatus(erro?.status);
  return { reason, message: mensagemDoCorpo(body, reason) };
}

/**
 * Pede a cotação. O corpo de erro é preservado (`preserveErrorData`) porque é
 * dali que sai a mensagem que diz QUAL campo está errado.
 */
export async function requestFreightQuote(
  request: QuoteRequest,
): Promise<FreightQuoteOutcome> {
  const validado = quoteRequestSchema.safeParse(request);
  if (!validado.success) {
    return {
      status: 'failed',
      failure: {
        reason: 'invalid_request',
        message: 'A cotação não pode ser enviada: confira CEPs, volumes e valor declarado.',
      },
    };
  }

  const resultado = await invokeEdge('freight-quote', {
    body: validado.data,
    timeoutMs: 25_000,
    // Cotação é leitura de preço: repetir um timeout só dobra a espera do vendedor.
    maxRetries: 0,
    preserveErrorData: true,
    validate: zodValidator(quoteResponseSchema),
  });

  if (resultado.error) {
    return { status: 'failed', failure: failureDoErro(resultado.error, resultado.data) };
  }
  return { status: 'ok', response: resultado.data as QuoteResponse };
}