import { quoteStatusSchema, type QuoteStatus } from '@/types/quote';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const quoteStatusLogger = createClientLogger('quotes_service');

/**
 * Sanitiza o `status` vindo do banco: se for um valor desconhecido pelo FE,
 * loga warn estruturado e faz fallback p/ 'pending' — nunca derruba a UI.
 */
export function sanitizeQuoteStatus(row: { id?: string; status?: unknown }): QuoteStatus {
  const parsed = quoteStatusSchema.safeParse(row.status);
  if (parsed.success) return parsed.data;
  quoteStatusLogger.warn('quote_status_unknown', {
    quote_id: row.id ?? null,
    status: String(row.status),
  });
  return 'pending';
}
