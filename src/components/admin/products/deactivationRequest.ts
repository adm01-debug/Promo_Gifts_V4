import type { RpcResult } from '@/hooks/products/useDiscontinuedProducts';

/**
 * Produto não se apaga (regra do dono). O antigo "Excluir" agora cria um pedido de
 * desativação pendente em product_deactivation_requests, aprovado por um humano em
 * /admin/descontinuados (fn_approve_product_deactivation).
 */
export const DELETE_BUTTON_DEACTIVATION_REASON =
  'Pedido pelo botão "Excluir" de Cadastros > Produtos';

export function deactivationRequestErrorMessage(res: RpcResult): string {
  if (res.error === 'ja_existe_solicitacao_pendente') {
    return 'Já existe um pedido de desativação pendente para este produto.';
  }
  if (res.error === 'produto_ja_inativo') return 'O produto já está inativo.';
  if (res.error === 'produto_nao_encontrado') return 'Produto não encontrado.';
  return res.hint ?? res.error ?? 'Tente novamente.';
}
