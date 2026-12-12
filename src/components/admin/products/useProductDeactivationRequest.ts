/**
 * Produto não se apaga (regra do dono). O antigo "Excluir" de Cadastros > Produtos cria um
 * pedido de desativação pendente em product_deactivation_requests, aprovado por um humano em
 * /admin/descontinuados (fn_approve_product_deactivation).
 */
import { toast } from 'sonner';
import { useAuditLog } from '@/hooks/admin';
import { useRequestDeactivation, type RpcResult } from '@/hooks/products/useDiscontinuedProducts';
import { logger } from '@/lib/logger';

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

interface DeactivationTarget {
  id: string;
  sku: string;
  name: string;
}

// Não apaga: cria um pedido de desativação pendente (aguarda aprovação humana).
export function useProductDeactivationRequest(
  selectedProduct: DeactivationTarget | null,
  setIsDeleteOpen: (open: boolean) => void,
) {
  const { logAction } = useAuditLog();
  const requestDeactivation = useRequestDeactivation();

  return async () => {
    if (!selectedProduct) return;
    try {
      const res = await requestDeactivation.mutateAsync({
        productId: selectedProduct.id,
        reason: DELETE_BUTTON_DEACTIVATION_REASON,
        reasonCode: 'manual',
      });
      if (!res.ok) {
        toast.error('Não foi possível pedir a desativação', {
          description: deactivationRequestErrorMessage(res),
        });
        return;
      }
      await logAction({
        action: 'UPDATE',
        entityType: 'products',
        entityId: selectedProduct.id,
        oldValues: { sku: selectedProduct.sku, name: selectedProduct.name },
        newValues: { deactivation_request: 'pending', reason: DELETE_BUTTON_DEACTIVATION_REASON },
      });
      toast.success('Pedido de desativação registrado', {
        description: `${selectedProduct.name} aguarda aprovação em Produtos descontinuados. O produto não foi apagado.`,
      });
      setIsDeleteOpen(false);
    } catch (error: unknown) {
      logger.error('Error requesting product deactivation:', error);
      toast.error('Erro ao pedir a desativação do produto');
    }
  };
}
