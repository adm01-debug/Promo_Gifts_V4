import { useQuery } from '@tanstack/react-query';
import { orderService } from '@/services/orderService';

export const ORDER_VIEW_KEY = 'order-view';

/** Pedido (cabeçalho + itens) visível ao usuário pela RLS `orders_select`. */
export function useOrderView(orderId: string | undefined) {
  return useQuery({
    queryKey: [ORDER_VIEW_KEY, orderId],
    queryFn: () => orderService.fetchOrderForCurrentSeller(orderId!),
    enabled: !!orderId,
    staleTime: 30_000,
  });
}
