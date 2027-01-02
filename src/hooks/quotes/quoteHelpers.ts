/**
 * quoteHelpers — Cálculos e payloads reutilizáveis de orçamentos
 */
import type { TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { discountAmountFor, roundMoney, sumMoney } from '@/lib/money';
import type { Quote, QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  findSublimacaoEmPecaColorida,
  mensagemSublimacaoComNomes,
} from '@/lib/personalization/sublimacao-so-branca';

/**
 * Hard limit on negotiation markup (%). Attempting to exceed this is a user
 * error — we throw instead of silently clamping so the UI can show a clear
 * validation message.
 * BUG-NEW-03 FIX: previously Math.min(50,...) clamped silently, causing
 * persisted totals to differ from what the user entered with no error shown.
 */
const MARKUP_MAX_PERCENT = 50;

/** Half-up rounding to 2 decimals — SSOT for monetary persistence */
export const round2 = (n: number | null | undefined): number => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
};

/**
 * Markup persistido sempre dentro de [0, MARKUP_MAX_PERCENT].
 * O banco agora REJEITA (CHECK valid_negotiation_markup_range) markup fora de faixa em vez de
 * clampar em silêncio; calculateQuoteTotals já lança erro acima do teto, mas markup negativo
 * escapava e seria gravado cru. Este clamp garante que o valor enviado nunca dispare o CHECK
 * e que o markup gravado seja exatamente o usado no cálculo.
 */
const clampMarkup = (v: number | null | undefined): number =>
  round2(Math.max(0, Math.min(MARKUP_MAX_PERCENT, v || 0)));

export function validateDiscount(
  quote: Partial<Quote>,
  totals: { subtotal: number; discountAmount: number },
) {
  if (quote.discount_percent && (quote.discount_percent < 0 || quote.discount_percent > 100)) {
    throw new Error('Desconto em porcentagem deve estar entre 0% e 100%');
  }
  // BUG-008: NaN comparisons always return false, so a NaN discountAmount would
  // silently pass the checks below and be persisted as NaN. Guard first.
  if (!Number.isFinite(totals.discountAmount)) {
    throw new Error(
      `Valor de desconto inválido: ${totals.discountAmount}. Recarregue a página e tente novamente.`,
    );
  }
  if (totals.discountAmount < 0) {
    throw new Error('O valor do desconto não pode ser negativo');
  }
  if (totals.discountAmount > totals.subtotal + 0.01) {
    throw new Error(
      `O desconto não pode exceder o subtotal (${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totals.subtotal)})`,
    );
  }
}

/**
 * Desconto da linha, em reais, já sem markup. O percentual do item tem
 * precedência sobre o valor (mesma regra do desconto do orçamento) e incide
 * sobre quantidade × preço + gravações do próprio item. É o que
 * fn_quote_items_calc_subtotal desconta em quote_items.subtotal.
 */
export function calculateItemDiscount(item: QuoteItem, base: number): number {
  if (!Number.isFinite(base)) return 0;
  const percent = Math.max(0, Math.min(100, item.discount_percentage || 0));
  if (percent > 0) return Math.min(round2(base), discountAmountFor(base, percent));
  const amount = Math.max(0, item.discount_amount || 0);
  return round2(Math.min(base, amount));
}

/**
 * Subtotal com markup = soma das MESMAS linhas que o cliente vê (unit_price e
 * personalizações com markup arredondado ao centavo, × quantidade), menos o
 * desconto da linha. SSOT usado por calculateQuoteTotals (persistido) e pelo
 * resumo do builder (exibido).
 */
export function calculateMarkedSubtotal(items: QuoteItem[], markupPercent: number): number {
  const factor = 1 + Math.max(0, Math.min(MARKUP_MAX_PERCENT, markupPercent || 0)) / 100;
  return sumMoney(
    items.map((item) => {
      const unit = roundMoney((item.unit_price || 0) * factor);
      const pers = (item.personalizations || []).reduce(
        (pSum, p) => pSum + roundMoney((p.total_cost || 0) * factor),
        0,
      );
      const bruto = unit * item.quantity + pers;
      const desconto = calculateItemDiscount(item, bruto);
      return round2(bruto - desconto);
    }),
  );
}

export function calculateQuoteTotals(quote: Partial<Quote>, items: QuoteItem[]) {
  // O desconto da linha entra no subtotal: o total do orçamento é sempre a soma
  // do que cada linha vale (fn_quote_items_calc_subtotal), nunca um bruto à parte.
  let lineDiscount = 0;
  const realSubtotal = items.reduce((sum, item) => {
    const baseTotal = item.quantity * item.unit_price;
    const persTotal = (item.personalizations || []).reduce(
      (pSum, p) => pSum + (p.total_cost || 0),
      0,
    );
    const bruto = baseTotal + persTotal;
    const desconto = calculateItemDiscount(item, bruto);
    lineDiscount += desconto;
    return sum + (bruto - desconto);
  }, 0);

  // BUG-NAN-GUARD FIX: NaN item prices (data corruption, API response gap) cause
  // realSubtotal to be NaN, which then silently propagates through totals → DB.
  // round2() would return 0 for NaN inputs (hiding the bug), so we throw explicitly
  // so the UI can surface a clear error instead of persisting wrong totals.
  if (!Number.isFinite(realSubtotal)) {
    throw new Error(
      `Subtotal dos itens inválido: ${realSubtotal}. Verifique se todos os itens possuem preço e quantidade válidos.`,
    );
  }

  const rawMarkup = quote.negotiation_markup_percent || 0;

  // BUG-NEW-03 FIX: previously used Math.min(50, ...) which silently clamped
  // values above 50% without any feedback to the user. Now throws explicitly
  // so the UI can show a proper validation message.
  if (rawMarkup > MARKUP_MAX_PERCENT) {
    throw new Error(
      `Margem de negociação não pode exceder ${MARKUP_MAX_PERCENT}%. Valor informado: ${rawMarkup}%.`,
    );
  }
  const markup = Math.max(0, rawMarkup);

  // ACH-091 (L659): o caminho agregado precisa somar as MESMAS linhas que o
  // cliente vê (unit_price com markup arredondado, × quantidade), em centavos.
  // `round2(realSubtotal * fator)` divergia em centavos (1,01×7 @13% → 7,99
  // contra 7,98 nas linhas) e a proposta impressa não fechava com o subtotal.
  const subtotal = markup > 0 ? calculateMarkedSubtotal(items, markup) : realSubtotal;

  const discountAmount = quote.discount_percent
    ? discountAmountFor(subtotal, quote.discount_percent)
    : quote.discount_amount || 0;
  // FIX-E10: clamp shipping_cost to ≥0 — negative freight makes no business sense
  const shippingCostValue =
    quote.shipping_type === 'fob_pre' ? round2(Math.max(0, quote.shipping_cost || 0)) : 0;
  const total = round2(subtotal - discountAmount + shippingCostValue);

  const finalBeforeShipping = subtotal - discountAmount;
  // Negative value is valid: means markup > apparent discount (seller has margin).
  // A base do limite é o valor antes de qualquer desconto, inclusive o da linha.
  const grossSubtotal = realSubtotal + lineDiscount;
  const realDiscountPercent =
    grossSubtotal > 0
      ? round2(((grossSubtotal - finalBeforeShipping) / grossSubtotal) * 100)
      : 0;

  return {
    subtotal: round2(subtotal),
    realSubtotal: round2(realSubtotal),
    discountAmount: round2(discountAmount),
    total: round2(total),
    realDiscountPercent,
    markup,
  };
}

export function buildInsertPayload(
  quote: Partial<Quote>,
  userId: string,
  orgId: string | null,
  totals: { subtotal: number; discountAmount: number; total: number },
): TablesInsert<'quotes'> & { contact_id: string | null } {
  // contact_id: real column in `quotes` absent from the stale generated types.
  // The intersection keeps the payload typed without TS2353.
  validateDiscount(quote, totals);

  // QBP-03 FIX (2026-06-22): Manter SSOT de desconto — apenas um dos dois campos
  // pode ser não-zero ao mesmo tempo. Antes, discount_amount calculado (subtotal *
  // discount_percent / 100) era gravado mesmo quando discount_percent estava ativo,
  // fazendo ambos os campos ficarem não-zero e disparando BUG-003 warning em TODOS
  // os carregamentos — tornando o warning inútil como detector de corrupção real.
  const usingPercent = (quote.discount_percent ?? 0) > 0;

  return {
    quote_number: quote.quote_number ?? '',
    client_id: quote.client_id || null,
    client_name: quote.client_name || '',
    client_email: quote.client_email || null,
    client_phone: quote.client_phone || null,
    client_company: quote.client_company || null,
    client_cnpj: quote.client_cnpj || null,
    contact_id: quote.contact_id ?? null,
    seller_id: userId,
    organization_id: orgId!,
    status: quote.status || 'draft',
    subtotal: round2(totals.subtotal),
    discount_percent: usingPercent ? round2(quote.discount_percent || 0) : 0,
    discount_amount: usingPercent ? 0 : round2(totals.discountAmount),
    total: round2(totals.total),
    negotiation_markup_percent: clampMarkup(quote.negotiation_markup_percent),
    payment_method: quote.payment_method || null,
    payment_terms: quote.payment_terms || null,
    delivery_time: quote.delivery_time || null,
    shipping_type: quote.shipping_type || null,
    shipping_cost: round2(quote.shipping_cost || 0),
    freight_plan: quote.freight_plan ?? null,
    freight_mix_mode: quote.freight_mix_mode || null,
    show_freight_plan_to_client: quote.show_freight_plan_to_client === true,
    notes: quote.notes || null,
    internal_notes: quote.internal_notes || null,
    valid_until: quote.valid_until || null,
  };
}

export function buildUpdatePayload(
  quote: Partial<Quote>,
  totals: { subtotal: number; discountAmount: number; total: number },
): TablesUpdate<'quotes'> & { contact_id: string | null } {
  // contact_id must always be present in the patch so update_quote_transactional
  // (which checks `_quote_patch ? 'contact_id'`) can clear the field when needed.
  validateDiscount(quote, totals);

  // QBP-03 FIX: ver buildInsertPayload — manter SSOT de desconto.
  const usingPercent = (quote.discount_percent ?? 0) > 0;

  return {
    client_id: quote.client_id || null,
    client_name: quote.client_name || '',
    client_email: quote.client_email || null,
    client_phone: quote.client_phone || null,
    client_company: quote.client_company || null,
    client_cnpj: quote.client_cnpj || null,
    contact_id: quote.contact_id ?? null,
    status: quote.status,
    subtotal: round2(totals.subtotal),
    discount_percent: usingPercent ? round2(quote.discount_percent || 0) : 0,
    discount_amount: usingPercent ? 0 : round2(totals.discountAmount),
    total: round2(totals.total),
    negotiation_markup_percent: clampMarkup(quote.negotiation_markup_percent),
    payment_method: quote.payment_method || null,
    payment_terms: quote.payment_terms || null,
    delivery_time: quote.delivery_time || null,
    shipping_type: quote.shipping_type || null,
    shipping_cost: round2(quote.shipping_cost || 0),
    freight_plan: quote.freight_plan ?? null,
    freight_mix_mode: quote.freight_mix_mode || null,
    show_freight_plan_to_client: quote.show_freight_plan_to_client === true,
    notes: quote.notes || null,
    internal_notes: quote.internal_notes || null,
    valid_until: quote.valid_until || null,
    updated_at: new Date().toISOString(),
  };
}

/** Mesmo conjunto de linhas para totais, payload e associação das artes. */
export function filterPersistableQuoteItems(items: QuoteItem[]): QuoteItem[] {
  return items.filter((item) => (item.quantity ?? 0) >= 1);
}

export function buildItemsInsertPayload(
  items: QuoteItem[],
  quoteId: string,
  options: { includeIdentity?: boolean } = {},
): TablesInsert<'quote_items'>[] {
  // FIX-E06: silently drop items with quantity < 1 before persisting; they indicate
  // a UI state that was never cleared and would create zero-value rows in the DB.
  const validItems = filterPersistableQuoteItems(items);

  // E575: sublimação só em peça branca, antes de qualquer POST.
  const sublimacaoEmPecaColorida = findSublimacaoEmPecaColorida(validItems);
  if (sublimacaoEmPecaColorida.length > 0) {
    throw new Error(
      mensagemSublimacaoComNomes(
        sublimacaoEmPecaColorida.map((i) => i.product_name || i.product_sku || i.product_id),
      ),
    );
  }

  // Cor é obrigatória ao salvar/enviar orçamento. Bloqueia no front-end antes do
  // request, evitando POST inválido e mensagem genérica do backend.
  const semCor = validItems.filter((item) => !item.color_name?.trim());
  if (semCor.length > 0) {
    const nomes = semCor.map((i) => i.product_name || i.product_sku || i.product_id).join(', ');
    throw new Error(
      `Selecione uma cor para o(s) produto(s) antes de salvar o orçamento: ${nomes}.`,
    );
  }

  return validItems.map((item, index) => ({
    ...(options.includeIdentity && item.id ? { id: item.id } : {}),
    quote_id: quoteId,
    product_id: item.product_id,
    product_variant_id: item.product_variant_id || null,
    product_name: item.product_name,
    product_description: item.product_description ?? null,
    product_sku: item.product_sku,
    product_image_url: item.product_image_url,
    has_personalization: item.has_personalization ?? Boolean(item.personalizations?.length),
    personalization_config: item.personalization_config ?? null,
    personalization_cost: round2(
      item.personalization_cost ??
        (item.personalizations || []).reduce((sum, p) => sum + (p.total_cost || 0), 0),
    ),
    mockup_urls: item.mockup_urls ?? [],
    artwork_urls: item.artwork_urls ?? [],
    quantity: item.quantity,
    unit_price: round2(item.unit_price),
    discount_percentage: round2(item.discount_percentage ?? 0),
    discount_amount: round2(item.discount_amount ?? 0),
    // BUG-B FIX: include personalization costs in item subtotal so that external
    // systems (N8N, Bitrix24, reports) receive correct per-item totals.
    // O desconto da linha é descontado aqui (fn_quote_items_calc_subtotal refaz a
    // mesma conta no banco): subtotal do item é sempre calculado, nunca aceito da tela.
    subtotal: round2(
      (() => {
        const bruto =
          item.unit_price * item.quantity +
          (item.personalizations || []).reduce((s, p) => s + (p.total_cost || 0), 0);
        return bruto - calculateItemDiscount(item, bruto);
      })(),
    ),
    color_name: item.color_name,
    color_hex: item.color_hex,
    size_code: item.size_code || null,
    gender: item.gender || null,
    notes: item.notes,
    sort_order: index,
    kit_group_id: item.kit_group_id || null,
    kit_name: item.kit_name || null,
    price_confirmed_at: item.price_confirmed_at ?? null,
    price_updated_at: item.price_updated_at ?? null,
    price_freshness_threshold_days: item.price_freshness_threshold_days ?? null,
    selected_packaging_id: item.selected_packaging_id ?? null,
    selected_packaging_name: item.selected_packaging_name ?? null,
    selected_packaging_unit_cost:
      item.selected_packaging_unit_cost === null || item.selected_packaging_unit_cost === undefined
        ? null
        : round2(item.selected_packaging_unit_cost),
    bitrix_product_id:
      item.bitrix_product_id !== null && item.bitrix_product_id !== undefined
        ? String(item.bitrix_product_id)
        : null,
  }));
}

export function buildPersonalizationsInsertPayload(
  personalizations: NonNullable<QuoteItem['personalizations']>,
  quoteItemId: string,
): TablesInsert<'quote_item_personalizations'>[] {
  return personalizations.map((p) => ({
    quote_item_id: quoteItemId,
    technique_id: p.technique_id || null,
    technique_name: p.technique_name || null,
    location_code: p.location_code || null,
    location_name: p.location_name || null,
    personalized_quantity: p.personalized_quantity || null,
    colors_count: p.colors_count || 1,
    positions_count: p.positions_count || 1,
    area_cm2: p.area_cm2,
    width_cm: p.width_cm,
    height_cm: p.height_cm,
    setup_cost: round2(p.setup_cost || 0),
    unit_cost: round2(p.unit_cost || 0),
    total_cost: round2(p.total_cost || 0),
    notes: p.notes,
  }));
}

/**
 * Mapa completo de todos os status possíveis de orçamento.
 * Sincronizado com o CHECK valid_quote_status no banco:
 * draft | pending | pending_approval | sent | viewed |
 * approved | converted | rejected | expired | cancelled
 *
 * FIX: versão anterior omitia pending_approval, viewed, converted e cancelled,
 * fazendo a UI exibir o valor cru do banco para esses status.
 */
export const STATUS_LABELS: Record<string, string> = {
  draft: 'Rascunho',
  pending: 'Pendente',
  pending_approval: 'Aguardando Aprovação',
  sent: 'Enviado',
  viewed: 'Visualizado',
  approved: 'Aprovado',
  converted: 'Convertido',
  rejected: 'Rejeitado',
  expired: 'Expirado',
  cancelled: 'Cancelado',
};
