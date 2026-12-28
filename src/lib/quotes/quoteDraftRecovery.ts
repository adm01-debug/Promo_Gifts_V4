import { z } from 'zod';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

// O banco devolve `null` no campo vazio; recusar isso tornava o rascunho inteiro ilegível.
const optionalNumber = z
  .number()
  .finite()
  .nullish()
  .transform((value) => value ?? undefined);
const optionalString = z
  .string()
  .nullish()
  .transform((value) => value ?? undefined);
const optionalUrls = z
  .array(z.string())
  .nullish()
  .transform((value) => value ?? undefined);
const nullableString = z.string().nullish();
function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const company = z
  .object({
    id: z.string(),
    name: z.string(),
    cnpj: optionalString,
    ramo_atividade: optionalString,
  })
  .passthrough();
const contact = z
  .object({
    id: z.string(),
    name: z.string(),
    email: optionalString,
    phone: optionalString,
    cargo: optionalString,
  })
  .passthrough();
const personalization = z
  .object({
    technique_id: z.string(),
    technique_name: optionalString,
    location_code: optionalString,
    location_name: optionalString,
    colors_count: optionalNumber,
    positions_count: optionalNumber,
    area_cm2: optionalNumber,
    width_cm: optionalNumber,
    height_cm: optionalNumber,
    personalized_quantity: optionalNumber,
    setup_cost: optionalNumber,
    unit_cost: optionalNumber,
    total_cost: optionalNumber,
    notes: optionalString,
  })
  .passthrough();

const item: z.ZodType<QuoteItem> = z
  .object({
    id: optionalString,
    quote_id: optionalString,
    product_id: z.string(),
    product_variant_id: nullableString,
    product_name: z.string(),
    product_description: nullableString,
    product_sku: optionalString,
    product_image_url: optionalString,
    has_personalization: z
      .boolean()
      .nullish()
      .transform((value) => value ?? undefined),
    personalization_config: z.json().optional(),
    personalization_cost: optionalNumber,
    mockup_urls: optionalUrls,
    artwork_urls: optionalUrls,
    quantity: z.number().finite(),
    unit_price: z.number().finite(),
    discount_percentage: optionalNumber,
    discount_amount: optionalNumber,
    subtotal: optionalNumber,
    color_name: optionalString,
    color_hex: optionalString,
    notes: optionalString,
    sort_order: optionalNumber,
    bitrix_product_id: z.union([z.string(), z.number().finite(), z.null()]).optional(),
    kit_group_id: nullableString,
    kit_name: nullableString,
    size_code: nullableString,
    gender: nullableString,
    product_category_id: nullableString,
    product_category_name: nullableString,
    price_updated_at: nullableString,
    price_freshness_threshold_days: z.number().finite().nullish(),
    price_confirmed_at: nullableString,
    selected_packaging_id: nullableString,
    selected_packaging_name: nullableString,
    selected_packaging_unit_cost: z.number().finite().nullish(),
    personalizations: z
      .array(personalization)
      .nullish()
      .transform((value) => value ?? undefined),
  })
  .passthrough();

export const quoteDraftRecoverySchema = z
  .object({
    clientId: nullableString,
    contactId: nullableString,
    companyInfo: company.nullish(),
    contactInfo: contact.nullish(),
    validityDays: nullableString,
    validUntil: z
      .string()
      .refine((value) => value === '' || isCalendarDate(value))
      .nullish(),
    discountType: z.enum(['amount', 'percent']).nullish(),
    discountValue: z.number().finite().nullish(),
    negotiationMarkup: z.number().finite().nullish(),
    notes: nullableString,
    internalNotes: nullableString,
    paymentMethod: nullableString,
    paymentTerms: nullableString,
    deliveryTime: z
      .string()
      .refine((value) => !value.startsWith('date:') || isCalendarDate(value.slice(5)))
      .nullish(),
    deliveryMode: z.enum(['data', 'prazo']).nullish(),
    deliveryDate: z.iso.datetime().nullish(),
    estimatedDeliveryDays: z.number().int().nonnegative().nullish(),
    shippingMethod: nullableString,
    shippingType: nullableString,
    shippingCost: z.number().finite().nullish(),
    items: z.array(item).nullish(),
  })
  .passthrough();

/**
 * Valida o rascunho lido do localStorage antes de ele virar estado do construtor.
 *
 * GUARD: o envelope e do disco do vendedor e pode estar corrompido ou editado a
 * mao. Sem isto, um `quantity: 'bad'` ou um item sem `product_id` entrava direto
 * no estado e o construtor mostrava preco NaN. Recusar NAO apaga o storage — o
 * rascunho e a unica copia do trabalho do vendedor e fica para investigacao.
 */
export function rascunhoRestauradoEValido(
  raw: unknown,
  aoRecusar: (motivo: unknown) => void,
): boolean {
  const parsed = quoteDraftRecoverySchema.safeParse(raw);
  if (parsed.success) return true;
  aoRecusar(parsed.error.issues);
  return false;
}
