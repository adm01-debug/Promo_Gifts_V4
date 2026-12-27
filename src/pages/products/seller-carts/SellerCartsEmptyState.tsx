import { useQueryClient } from '@tanstack/react-query';
import { EmptyState } from '@/components/common/EmptyState';
import { QUERY_KEY } from '@/hooks/products/useSellerCarts.helpers';

interface Props {
  isError: boolean;
  onCreate: () => void;
}

/**
 * Lista vazia por falha de leitura não é "primeira vez": oferecer "criar" ali
 * faz o vendedor recriar um carrinho que já existe.
 */
export function SellerCartsEmptyState({ isError, onCreate }: Props) {
  const queryClient = useQueryClient();

  if (isError) {
    return (
      <EmptyState
        variant="cart"
        title="Não foi possível carregar seus carrinhos"
        description="Seus carrinhos continuam guardados. Tente novamente em instantes."
        action={{
          label: 'Tentar novamente',
          onClick: () => {
            queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
          },
        }}
      />
    );
  }

  return (
    <EmptyState
      variant="cart"
      title="Monte o carrinho perfeito para seu cliente"
      description="Crie carrinhos vinculados a empresas, adicione produtos do catálogo e gere orçamentos profissionais em segundos."
      action={{ label: 'Criar Primeiro Carrinho', onClick: onCreate }}
    />
  );
}
