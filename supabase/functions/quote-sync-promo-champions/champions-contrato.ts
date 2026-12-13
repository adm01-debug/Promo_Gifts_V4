// Cópia fixada do contrato que o Promo Champions aplica no receive-quote-webhook.
// Usada SÓ pelos testes: prova que o corpo montado aqui passa na validação de lá.
//
// Fonte: Promo_Champions_V2.1/supabase/functions/_shared/webhook-validator.ts
// (WebhookContracts.quoteSync, contrato 1.3.0 + quote.seller_email) e
// Promo_Champions_V2.1/supabase/functions/receive-quote-webhook/status-mapping.ts
// (QUOTE_STATUS_MAP). Mudou lá → atualize aqui; o teste do Champions
// receive-quote-webhook/contrato-gifts.test.ts faz a prova no sentido inverso
// com um corpo real gerado por este edge.
import { z } from "npm:zod@3.23.8";

export const CHAMPIONS_QUOTE_SYNC_CONTRACT = z.object({
  action: z.literal("create_or_update_quote"),
  quote: z.object({
    id: z.string().min(1),
    quote_number: z.string().min(1),
    status: z.string().min(1),
    subtotal: z.number().nonnegative().optional(),
    discount_percent: z.number().min(0).max(100).optional(),
    discount_amount: z.number().nonnegative().optional(),
    total: z.number().nonnegative(),
    client_id: z.string().optional().nullable(),
    client_name: z.string().min(1),
    client_email: z.string().email().optional().nullable(),
    client_phone: z.string().optional().nullable(),
    seller_id: z.string().optional().nullable(),
    seller_name: z.string().optional().nullable(),
    seller_email: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    valid_until: z.string().optional().nullable(),
    items: z.array(
      z.object({
        product_id: z.string().optional(),
        product_name: z.string().min(1),
        product_sku: z.string().optional(),
        quantity: z.number().positive(),
        unit_price: z.number().nonnegative(),
        subtotal: z.number().nonnegative().optional(),
        color_name: z.string().optional(),
        personalizations: z.array(z.record(z.unknown())).optional(),
      }).passthrough(),
    ).min(1),
    created_at: z.string().optional(),
  }).refine(
    (q) => (q.client_email && q.client_email.length > 0) || (q.client_phone && q.client_phone.length > 0),
    { message: "É obrigatório fornecer client_email ou client_phone" },
  ),
  pdf_base64: z.string().optional(),
  timestamp: z.string().optional(),
});

/** Status externos que o Champions aceita (chaves de QUOTE_STATUS_MAP). */
export const CHAMPIONS_STATUS_ACEITOS = [
  "draft", "sent", "pending", "approved", "accepted", "rejected", "declined", "expired", "cancelled",
] as const;
