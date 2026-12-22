/**
 * Promo Champions sync ? chama o edge `quote-sync-promo-champions`, que l? o
 * or?amento COMPLETO no banco (cabe?alho + itens + grava??es) e faz POST em
 * `receive-quote-webhook` do Promo Champions com `x-api-key` =
 * `QUOTE_SYNC_API_KEY`. N?o passa pelo `webhook-dispatcher`/`outbound_webhooks`:
 * aquele canal entrega evento magro, sem itens, e o Champions recusa converter
 * or?amento sem itens em pedido. Idempot?ncia l?: upsert por `external_quote_id`
 * + `x-correlation-key` derivada de `quote.id` + `updated_at`.
 */
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import type { Quote } from '@/hooks/quotes';
import { invokeEdge, newIdempotencyKey } from '@/lib/edge/safeInvokeCall';
import { isValidQuoteTransition } from '@/lib/quote-status-config';
import { isQuoteStatus } from '@/types/quote';
import { updateQuoteStatusSafely } from '@/lib/quotes/status-transition';

interface SyncPromoChampionsParams {
  quote: Quote;
  userEmail?: string;
  logQuoteHistory: (
    quoteId: string,
    action: string,
    description: string,
    meta?: Record<string, unknown>,
  ) => Promise<void>;
}

export async function syncQuoteToPromoChampions({
  quote,
  userEmail,
  logQuoteHistory,
}: SyncPromoChampionsParams): Promise<{ success: boolean; updatedQuote?: Partial<Quote> }> {
  if (!quote.id) {
    toast.error('Orçamento sem identificador válido');
    return { success: false };
  }
  const quoteId = quote.id;

  logQuoteHistory(quoteId, 'sync_started', 'Sincronização com Promo Champions iniciada').catch(
    (err) => {
      logger.warn('logQuoteHistory(sync_started PC) failed', { err, quoteId });
    },
  );

  // Evento canônico `quote.sent` — o dispatcher fanout para todos os webhooks
  // registrados que assinam esse evento (Promo Champions inclui-se aí).
  // `correlation_key` no payload garante dedupe no destino.
  const correlationKey = `quote:${quoteId}:sent:${quote.updated_at ?? ''}`;

  const { data, error } = await invokeEdge<{ ok?: boolean; error?: string }>(
    'quote-sync-promo-champions',
    {
      idempotencyKey: newIdempotencyKey(),
      body: {
        quote_id: quoteId,
        quote_number: quote.quote_number,
        status: quote.status,
        client_id: quote.client_id,
        client_name: quote.client_name,
        total: quote.total,
        updated_at: quote.updated_at,
        seller_email: userEmail,
      },
    },
  );

  if (error || data?.ok === false) {
    const msg = data?.error || error?.message || 'Erro desconhecido';
    await logQuoteHistory(
      quoteId,
      'sync_error',
      `Falha ao sincronizar com Promo Champions: ${msg}`,
    );
    throw new Error(msg);
  }

<<<<<<< HEAD
  // A transição para `sent` era feita pelo sync do Bitrix24. Ao substituí-lo,
  // ela passa a ocorrer aqui — pelo caminho único de escrita de status.
=======
  // Transição `→ sent` vinha do fluxo Bitrix (removido). Passa pelo caminho único
  // de escrita de status (CAS): só avança se o status atual permitir; sem isso o
  // orçamento ficava 'draft'/'pending' na tela mesmo depois de enviado ao CRM.
>>>>>>> 2ab233f24e (chore(bitrix): remover Bitrix24 do código, admin e CSP (E3/E4/E5))
  let updatedQuote: Partial<Quote> | undefined;
  if (isQuoteStatus(quote.status) && isValidQuoteTransition(quote.status, 'sent')) {
    try {
      await updateQuoteStatusSafely({
        quoteId,
        from: quote.status,
        to: 'sent',
        source: 'ui',
      });
      updatedQuote = { status: 'sent' };
    } catch (err) {
<<<<<<< HEAD
      logger.error('Failed to update quote status after Promo Champions sync', { err, quoteId });
      toast.warning('Enviado ao Promo Champions, mas o status não foi atualizado para Enviado');
      logger.warn('sync_status_update_failed', { err, quoteId });

=======
      logger.warn('sync_status_update_failed', { err, quoteId });
      toast.warning('Enviado ao Promo Champions, mas o status não foi atualizado para Enviado');
>>>>>>> 2ab233f24e (chore(bitrix): remover Bitrix24 do código, admin e CSP (E3/E4/E5))
    }
  }

  await logQuoteHistory(quoteId, 'sync_success', 'Orçamento enviado ao Promo Champions', {
    metadata: { correlation_key: correlationKey },
    ...(updatedQuote ? { newValue: 'sent' } : {}),
  });

  toast.success('Orçamento enviado ao Promo Champions!');
<<<<<<< HEAD
  return { success: true, updatedQuote };
=======
  return { success: true, ...(updatedQuote ? { updatedQuote } : {}) };
>>>>>>> 2ab233f24e (chore(bitrix): remover Bitrix24 do código, admin e CSP (E3/E4/E5))
}
