/**
 * Tradução dos erros das RPCs de ciclo de vida do orçamento
 * (`soft_delete_quote`, `convert_quote_to_order`) para mensagens em PT-BR.
 *
 * As funções do banco levantam `RAISE EXCEPTION` com ERRCODE conhecido
 * (`P0002` não encontrado, `23514` status terminal/imutável, `42501` sem
 * permissão) e, no caso da conversão, mensagens de negócio sem ERRCODE próprio.
 */
export interface RpcErrorLike {
  code?: string | null;
  message?: string | null;
}

const asRpcError = (err: unknown): RpcErrorLike =>
  typeof err === 'object' && err !== null ? (err as RpcErrorLike) : { message: String(err) };

export function mapQuoteCancelError(err: unknown): string {
  const { code, message } = asRpcError(err);
  if (code === 'P0002') return 'Orçamento não encontrado ou sem acesso.';
  if (code === '42501') return 'Sem permissão: só o dono, o criador ou um coordenador cancela.';
  if (code === '23514') {
    return /convertido|cancelado|converted|cancelled/i.test(message ?? '')
      ? 'Orçamento já convertido ou cancelado não pode ser cancelado.'
      : 'Orçamento aprovado não pode ser cancelado.';
  }
  return message || 'Não foi possível cancelar o orçamento.';
}

export function mapQuoteConvertError(err: unknown): string {
  const { code, message } = asRpcError(err);
  const text = message ?? '';
  if (code === '42501' || /Sem permiss/i.test(text)) {
    return 'Sem permissão: só o vendedor responsável ou um coordenador converte.';
  }
  if (/já foi convertido/i.test(text)) return 'Este orçamento já foi convertido em pedido.';
  if (/Apenas orçamentos aprovados/i.test(text)) {
    return 'Só orçamento aprovado pode virar pedido.';
  }
  if (/não encontrado/i.test(text)) return 'Orçamento não encontrado ou sem acesso.';
  return text || 'Não foi possível converter o orçamento em pedido.';
}

/** Dados que a RPC `convert_quote_to_order` devolve (jsonb). */
export interface ConvertedOrderResult {
  id: string;
  order_number: string | null;
  status: string | null;
}

export function parseConvertedOrder(data: unknown): ConvertedOrderResult {
  const row = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  if (typeof row.id !== 'string') throw new Error('Resposta inválida da conversão em pedido.');
  return {
    id: row.id,
    order_number: typeof row.order_number === 'string' ? row.order_number : null,
    status: typeof row.status === 'string' ? row.status : null,
  };
}
