/**
 * Envio do orçamento ao CRM interno da Promo Brindes (substituto do Bitrix24).
 *
 * Chama a RPC `public.fn_sync_quote_to_crm`, que cria/atualiza o negócio
 * (`crm_deals` + `crm_deal_items`) de forma idempotente por `quote_id` e grava
 * `quotes.crm_deal_id`. A RPC valida sessão e permissão no banco.
 *
 * O PDF da proposta é opcional: se a geração/upload em `art-files` falhar, o
 * envio segue sem `pdf_url` (mesmo comportamento tolerante do legado Bitrix).
 */
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { generateProposalPDFv2 } from '@/utils/proposalPdfReactGenerator';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';
import type { Quote } from '@/hooks/quotes';
import { untypedRpc } from '@/lib/supabase-untyped';
import { isValidQuoteTransition } from '@/lib/quote-status-config';
import { isQuoteStatus } from '@/types/quote';
// Validade do link do PDF da proposta enviado ao CRM (`pdf_url`). O bucket
// `art-files` e privado: o link precisa ser assinado (7 dias). Herdado do
// antigo QuoteBitrixSync (removido junto com o Bitrix24).
export const QUOTE_PDF_SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

interface SyncCrmParams {
  quote: Quote;
  proposalData: ProposalTemplateData;
  logQuoteHistory: (
    quoteId: string,
    action: string,
    description: string,
    meta?: Record<string, unknown>,
  ) => Promise<void>;
}

const crmSyncResultSchema = z.object({
  ok: z.boolean(),
  code: z.string().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
  deal_id: z.string().optional(),
  deal_number: z.coerce.number().nullable().optional(),
  stage: z.string().optional(),
  status: z.string().optional(),
  quote_id: z.string().optional(),
  quote_number: z.string().optional(),
});

export type CrmSyncResult = z.infer<typeof crmSyncResultSchema>;

/** Status finais em que o orçamento não é mais enviado ao CRM. */
const FINAL_STATUSES: ReadonlyArray<Quote['status']> = [
  'approved',
  'converted',
  'cancelled',
  'rejected',
  'expired',
];

export async function syncQuoteToCrm({
  quote,
  proposalData,
  logQuoteHistory,
}: SyncCrmParams): Promise<{
  success: boolean;
  updatedQuote?: Partial<Quote>;
}> {
  if (!quote.id) {
    toast.error('Orçamento sem identificador válido');
    return { success: false };
  }
  const quoteId = quote.id;

  if (FINAL_STATUSES.includes(quote.status)) {
    toast.error('Orçamento em status final não pode ser enviado ao CRM Promo');
    return { success: false };
  }

  if (Array.isArray(quote.items) && quote.items.length === 0) {
    toast.error('Orçamento sem itens', {
      description: 'Adicione produtos antes de enviar ao CRM Promo.',
    });
    return { success: false };
  }

  logQuoteHistory(quoteId, 'sync_started', 'Envio ao CRM Promo iniciado').catch((err) => {
    logger.warn('logQuoteHistory(sync_started CRM) failed', { err, quoteId });
  });

  let pdfStorageUrl: string | null = null;
  try {
    const blob = await generateProposalPDFv2(proposalData, { isDraft: quote.status === 'draft' });
    const filename = `proposta-${(quote.quote_number || quoteId).replace(/\s+/g, '')}.pdf`;
    const storagePath = `quotes/${quoteId}/${filename}`;
    const { error: uploadError } = await supabase.storage
      .from('art-files')
      .upload(storagePath, blob, { contentType: 'application/pdf', upsert: true });

    if (uploadError) {
      logger.warn('PDF upload failed (CRM sync):', uploadError);
    } else {
      const { data: signed, error: signError } = await supabase.storage
        .from('art-files')
        .createSignedUrl(storagePath, QUOTE_PDF_SIGNED_URL_TTL_SECONDS);
      if (signError || !signed?.signedUrl) {
        logger.warn('PDF signed URL failed (CRM sync):', signError);
      } else {
        pdfStorageUrl = signed.signedUrl;
      }
    }
  } catch (pdfErr) {
    logger.warn('PDF generation failed (CRM sync):', pdfErr);
  }

  const { data: raw, error } = await untypedRpc('fn_sync_quote_to_crm', {
    p_quote_id: quoteId,
    p_pdf_url: pdfStorageUrl,
  });

  if (error) {
    const msg = error.message || 'Erro desconhecido';
    await logQuoteHistory(quoteId, 'sync_error', `Falha ao enviar ao CRM Promo: ${msg}`);
    throw new Error(msg);
  }

  const parsed = crmSyncResultSchema.safeParse(raw);
  if (!parsed.success) {
    await logQuoteHistory(
      quoteId,
      'sync_error',
      'Falha ao enviar ao CRM Promo: resposta inesperada do servidor',
    );
    throw new Error('Resposta inesperada do servidor ao enviar ao CRM Promo.');
  }
  const data = parsed.data;
  if (!data.ok) {
    const msg = data.error || 'Erro desconhecido';
    await logQuoteHistory(quoteId, 'sync_error', `Falha ao enviar ao CRM Promo: ${msg}`);
    throw new Error(msg);
  }

  const dealId = data.deal_id ?? null;

  const canTransitionToSent =
    isQuoteStatus(quote.status) && isValidQuoteTransition(quote.status, 'sent');

  let updatePersisted = true;
  if (canTransitionToSent) {
    try {
      const { error: updateError } = await supabase
        // rls-allow: update por id; RLS valida ownership
        .from('quotes')
        // synced_to_bitrix é o espelho de "sincronizado com o CRM" usado pelos
        // chips/relatórios da lista; a RPC grava, mas RLS pode barrar a linha.
        .update({ status: 'sent', synced_to_bitrix: true })
        .eq('id', quoteId);
      if (updateError) throw updateError;
    } catch (err) {
      updatePersisted = false;
      logger.error('Failed to update quote status after CRM sync', { err, quoteId });
    }
  }

  await logQuoteHistory(
    quoteId,
    'sync_success',
    `Sincronizado com CRM Promo${data.deal_number ? ` — negócio #${data.deal_number}` : ''}`,
    { newValue: dealId ?? undefined },
  );

  const crmFields: Partial<Quote> = {
    ...(dealId ? { crm_deal_id: dealId } : {}),
    synced_to_bitrix: true,
  };

  if (!updatePersisted) {
    toast.warning('Enviado ao CRM Promo, mas o status do orçamento não foi atualizado');
    return { success: true, updatedQuote: crmFields };
  }

  toast.success(data.message || 'Orçamento enviado ao CRM Promo!');

  return {
    success: true,
    updatedQuote: {
      ...(canTransitionToSent ? { status: 'sent' as const } : {}),
      ...crmFields,
    },
  };
}
