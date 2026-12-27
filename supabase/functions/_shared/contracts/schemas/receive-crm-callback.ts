/**
 * supabase/functions/_shared/contracts/schemas/receive-crm-callback.ts
 *
 * Contrato do retorno de status de orçamento vindo do CRM Promo Champions
 * (`receive-crm-callback`).
 *
 * v1: corpo que o Champions envia hoje em produção. Aceita chaves extras.
 *     É o default enquanto o Champions não pedir versão.
 * v2: strict. Recusa chaves desconhecidas e exige os dados sem os quais o
 *     evento não serve para nada: motivo na recusa e identificação do pedido
 *     em `order_created`.
 */

import { z } from "npm:zod@3.23.8";

/**
 * SSOT dos event_type aceitos. Espelha o CHECK constraint
 * `chk_crm_callback_events_event_type` no banco canônico. Qualquer
 * mudança aqui exige migration correspondente (e vice-versa).
 */
export const ALLOWED_EVENT_TYPES = [
  "approved",
  "rejected",
  "order_created",
  "sent_to_client",
  "expired",
  "change_requested",
] as const;

const PayloadFields = {
  order_id: z.string().uuid().optional(),
  order_number: z.string().max(64).optional(),
  rejection_reason: z.string().max(2000).optional(),
  approved_by: z.string().max(255).optional(),
  total_value: z.number().finite().optional(),
  champions_mudanca_id: z.string().uuid().optional(),
  change_text: z.string().trim().min(3).max(2000).optional(),
  change_channel: z.enum(["whatsapp", "email", "telefone", "reuniao"]).optional(),
};

/** Mudança pedida pelo cliente só serve completa: chave de repetição, texto e canal. */
function exigirMudancaCompleta(
  body: { event_type: string; payload: Record<string, unknown> },
  ctx: z.RefinementCtx,
) {
  if (body.event_type !== "change_requested") return;
  for (const campo of ["champions_mudanca_id", "change_text", "change_channel"]) {
    if (body.payload[campo] !== undefined) continue;
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payload", campo],
      message: `${campo} is required when event_type is change_requested`,
    });
  }
}

// ---------------------------------------------------------------------------
// v1: compat com produção
// ---------------------------------------------------------------------------

export const ReceiveCrmCallbackV1 = z.object({
  external_quote_id: z.string().uuid(),
  crm_quote_id: z.string().uuid().optional(),
  event_type: z.enum(ALLOWED_EVENT_TYPES),
  status: z.string().optional(),
  occurred_at: z.string().datetime({ offset: true }),
  payload: z
    .object(PayloadFields)
    .catchall(z.any())
    .default({}),
}).superRefine(exigirMudancaCompleta);

// ---------------------------------------------------------------------------
// v2: strict
// ---------------------------------------------------------------------------

export const ReceiveCrmCallbackV2 = z.object({
  external_quote_id: z.string().uuid(),
  crm_quote_id: z.string().uuid(),
  event_type: z.enum(ALLOWED_EVENT_TYPES),
  occurred_at: z.string().datetime({ offset: true }),
  payload: z.object({
    ...PayloadFields,
    order_number: z.string().trim().min(1).max(64).optional(),
    rejection_reason: z.string().trim().min(1).max(2000).optional(),
    total_value: z.number().finite().nonnegative().optional(),
    quote_number: z.string().trim().min(1).max(64).optional(),
  }).strict(),
}).strict().superRefine((body, ctx) => {
  exigirMudancaCompleta(body, ctx);
  if (body.event_type === "rejected" && !body.payload.rejection_reason) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payload", "rejection_reason"],
      message: "rejection_reason is required when event_type is rejected",
    });
  }
  if (
    body.event_type === "order_created" && !body.payload.order_id && !body.payload.order_number
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payload", "order_number"],
      message: "order_id or order_number is required when event_type is order_created",
    });
  }
});

// ---------------------------------------------------------------------------
// Schemas exportados
// ---------------------------------------------------------------------------

export const ReceiveCrmCallbackSchemas = {
  name: "receive-crm-callback",
  versions: {
    "1": ReceiveCrmCallbackV1,
    "2": ReceiveCrmCallbackV2,
  },
  defaultVersion: "1" as const,
  deprecated: [
    {
      version: "1",
      sunset: "2027-06-30",
      migrationUrl:
        "https://github.com/adm01-debug/Promo_Gifts_V4/blob/main/docs/contracts/MIGRATION_GUIDE.md#receive-crm-callback-v1-v2",
    },
  ],
};

export type ReceiveCrmCallbackV1Payload = z.infer<typeof ReceiveCrmCallbackV1>;
export type ReceiveCrmCallbackV2Payload = z.infer<typeof ReceiveCrmCallbackV2>;
