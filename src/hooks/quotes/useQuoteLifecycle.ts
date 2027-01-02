/**
 * Hooks do ciclo de vida do orçamento: cancelar (`soft_delete_quote`) e
 * converter em pedido (`convert_quote_to_order`).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { invalidateQuoteCaches } from '@/hooks/quotes/quoteCacheInvalidation';
import { quoteService } from '@/services/quoteService';
import { quoteLifecycleService } from '@/services/quoteLifecycleService';
import { isValidQuoteTransition } from '@/lib/quote-status-config';
import { isQuoteStatus } from '@/types/quote';
import { sanitizeError } from '@/lib/security/sanitize-error';

export const QUOTE_ORDER_LINK_KEY = 'quote-order-link';

/** O orçamento ainda aceita cancelamento? (espelha QUOTE_VALID_TRANSITIONS ⊆ banco) */
export function canCancelQuoteStatus(status: string | null | undefined): boolean {
  return isQuoteStatus(status) && isValidQuoteTransition(status, 'cancelled');
}

/**
 * Regra de exibição do botão "Converter em pedido": orçamento aprovado, sem pedido
 * e usuário é o vendedor responsável ou coordenação+. O banco continua sendo a
 * autoridade (42501), isto só evita oferecer uma ação que seria recusada.
 */
export function canConvertQuote(input: {
  status: string | null | undefined;
  hasOrder: boolean;
  userId: string | null | undefined;
  sellerId: string | null | undefined;
  isCoordOrAbove: boolean;
}): boolean {
  if (input.status !== 'approved' || input.hasOrder) return false;
  if (input.isCoordOrAbove) return true;
  return !!input.userId && input.userId === input.sellerId;
}

/** Cancela no banco e registra no histórico. Lança erro se o banco recusar. */
export async function cancelQuoteKeepingHistory(quoteId: string, userId: string | undefined) {
  await quoteLifecycleService.cancelQuote(quoteId);
  if (userId) {
    // best-effort: logHistory já engole falha de escrita
    await quoteService.logHistory(quoteId, userId, 'cancelled', 'Orçamento cancelado', {
      newValue: 'cancelled',
    });
  }
}

export function useCancelQuote() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (quoteId: string) => cancelQuoteKeepingHistory(quoteId, user?.id),
    onSuccess: () => {
      invalidateQuoteCaches(queryClient);
      toast.success('Orçamento cancelado.');
    },
    onError: (err: unknown) => {
      toast.error('Não foi possível cancelar', {
        description: sanitizeError(err),
      });
    },
  });
}

/** Pedido já gerado a partir do orçamento (null = ainda não convertido). */
export function useQuoteOrderLink(quoteId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [QUOTE_ORDER_LINK_KEY, quoteId],
    queryFn: () => quoteLifecycleService.fetchOrderByQuote(quoteId!),
    enabled: enabled && !!quoteId,
    staleTime: 30_000,
  });
}

export function useConvertQuoteToOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: { quoteId: string; sellerId: string; organizationId?: string | null }) =>
      quoteLifecycleService.convertQuoteToOrder(params),
    onSuccess: (order, { quoteId }) => {
      invalidateQuoteCaches(queryClient);
      void queryClient.invalidateQueries({ queryKey: [QUOTE_ORDER_LINK_KEY, quoteId] });
      toast.success(order.order_number ? `Pedido ${order.order_number} criado.` : 'Pedido criado.');
    },
    onError: (err: unknown) => {
      toast.error('Não foi possível converter em pedido', {
        description: sanitizeError(err),
      });
    },
  });
}
