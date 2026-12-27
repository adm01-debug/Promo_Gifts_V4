/** Quem vende, criou ou responde pelo orçamento não decide o desconto dele. O banco também recusa. */
interface DonosDoPedido {
  seller_id: string | null;
  quotes?: {
    seller_id?: string | null;
    created_by?: string | null;
    assigned_to?: string | null;
  } | null;
}

export function pedidoEhMeu(pedido: DonosDoPedido, userId: string | null | undefined): boolean {
  if (!userId) return false;
  const { quotes } = pedido;
  return [pedido.seller_id, quotes?.seller_id, quotes?.created_by, quotes?.assigned_to].includes(
    userId,
  );
}
