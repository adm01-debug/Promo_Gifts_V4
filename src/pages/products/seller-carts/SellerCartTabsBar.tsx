import { useNavigate } from 'react-router-dom';
import { CartTabsRich } from '@/components/cart/CartTabsRich';
import { useSellerCartContext } from '@/contexts/SellerCartContext';

interface SellerCartTabsBarProps {
  onNew: () => void;
}

/**
 * Barra de tabs dos carrinhos do vendedor.
 *
 * `CartTabsRich` (status dot, contador colorido, botão "+") existia pronto e
 * com 0 importadores, enquanto o docblock de `SellerCartsPage` já prometia
 * "Tabs ricas". Este wrapper existe porque `SellerCartsPage.tsx` está no
 * baseline de tamanho (1195 linhas) e não pode crescer: ele lê o contexto de
 * carrinhos e navega para `/carrinhos/:id` — a rota é a fonte do carrinho ativo.
 */
export function SellerCartTabsBar({ onNew }: SellerCartTabsBarProps) {
  const navigate = useNavigate();
  const { carts, activeCartId, isLoading, canCreateCart } = useSellerCartContext();

  if (carts.length === 0) return null;

  return (
    <CartTabsRich
      carts={carts}
      activeCartId={activeCartId}
      canCreateCart={canCreateCart}
      onSelect={(id) => navigate(`/carrinhos/${id}`)}
      onNew={onNew}
      isLoading={isLoading}
    />
  );
}