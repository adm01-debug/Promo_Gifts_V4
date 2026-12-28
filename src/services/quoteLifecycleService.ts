/**
 * Ciclo de vida do orçamento via RPCs transacionais do banco:
 *  - `soft_delete_quote`      → cancela (status 'cancelled'), sem apagar histórico;
 *  - `convert_quote_to_order` → orçamento aprovado vira pedido (orders/order_items).
 *
 * Arquivo próprio (e não `quoteService`) para não colidir com o CAS de status.
 */
import { supabase } from '@/integrations/supabase/client';
import {
  mapQuoteCancelError,
  mapQuoteConvertError,
  parseConvertedOrder,
  type ConvertedOrderResult,
} from '@/lib/quotes/quote-lifecycle-errors';
import { RlsDeniedError } from '@/lib/security/sanitize-error';
import { assertQuoteOrderConversionInGifts } from '@/lib/quotes/champions-ownership';
import { callQuotesLifecycle } from '@/lib/quotes/quotesLifecycleCall';

export interface QuoteOrderLink {
  id: string;
  order_number: string | null;
}

export const quoteLifecycleService = {
  /** Cancela o orçamento (exclusão lógica). Lança erro com mensagem PT-BR segura para exibir (RlsDeniedError). */
  async cancelQuote(quoteId: string): Promise<void> {
    const { error } = await supabase.rpc('soft_delete_quote', { _quote_id: quoteId });
    if (error) throw new RlsDeniedError(mapQuoteCancelError(error));
  },

  /** Converte orçamento aprovado em pedido. Lança erro com mensagem PT-BR segura para exibir (RlsDeniedError). */
  async convertQuoteToOrder(params: {
    quoteId: string;
    sellerId: string;
    organizationId?: string | null;
  }): Promise<ConvertedOrderResult> {
    // Decisão do dono (13/12/2026): o pedido nasce no Promo Champions, não aqui.
    assertQuoteOrderConversionInGifts();
    const { data, error } = await callQuotesLifecycle<unknown>('convert_quote_to_order', {
      p_quote_id: params.quoteId,
      p_seller_id: params.sellerId,
      ...(params.organizationId ? { p_organization_id: params.organizationId } : {}),
    });
    if (error) throw new RlsDeniedError(mapQuoteConvertError(error));
    return parseConvertedOrder(data);
  },

  /** Pedido gerado a partir do orçamento (RLS `orders_select`); null se não houver/visível. */
  async fetchOrderByQuote(quoteId: string): Promise<QuoteOrderLink | null> {
    const { data, error } = await supabase
      // rls-allow: policy orders_select escopa por vendedor/coordenação; lookup por quote_id devolve null se não visível.
      .from('orders')
      .select('id, order_number')
      .eq('quote_id', quoteId)
      .maybeSingle();
    if (error) throw error;
    return data ? { id: data.id, order_number: data.order_number ?? null } : null;
  },
};
