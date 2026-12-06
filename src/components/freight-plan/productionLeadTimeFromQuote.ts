/**
 * Leitura do prazo de produção de um orçamento já salvo.
 *
 * O builder calcula o prazo enquanto o vendedor digita (tem itens e produto na
 * mão). Em leitura o orçamento só traz o que foi persistido: `delivery_time`
 * (`date:AAAA-MM-DD` ou a chave do seletor, tipo `21_dias`) e, em cada item, o
 * produto e a quantidade personalizada. Este módulo converte essas duas fontes
 * no que `useProductionLeadTime` espera, sem inventar dado que o banco não tem.
 */
import type { IsoDate } from '@/lib/lead-time';
import type { LeadTimeQuoteItemInput } from '@/hooks/freight/useProductionLeadTime';

/** Duração do seletor de prazo do builder (`21_dias`) em dias corridos. */
export interface SelectorDeliveryTime {
  days: number;
}

export interface QuoteLeadTimeSnapshot {
  mode: 'data' | 'prazo';
  requestedDate: IsoDate | null;
  estimatedDeliveryDays: number | null;
  items: LeadTimeQuoteItemInput[];
}

const SELECTOR_DELIVERY_TIME = /^(\d{1,3})_dias$/;

function isIsoDate(value: string): value is IsoDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** `date:2026-12-24` → `2026-12-24`; qualquer outro formato → `null`. */
export function parseRequestedDeliveryDate(deliveryTime: string | null | undefined): IsoDate | null {
  if (!deliveryTime?.startsWith('date:')) return null;
  const raw = deliveryTime.slice(5);
  return isIsoDate(raw) ? raw : null;
}

/** `21_dias` → `{ days: 21 }`; `date:…`, vazio ou texto solto → `null`. */
export function parseSelectorDeliveryTime(
  deliveryTime: string | null | undefined,
): SelectorDeliveryTime | null {
  if (!deliveryTime) return null;
  const match = SELECTOR_DELIVERY_TIME.exec(deliveryTime);
  if (!match) return null;
  const days = Number(match[1]);
  return Number.isFinite(days) && days > 0 && days <= 365 ? { days } : null;
}

interface QuoteLeadTimeItemSource {
  product_id?: string | null;
  quantity: number;
  personalizations?: readonly {
    technique_id?: string | null;
    location_code?: string | null;
    personalized_quantity?: number | null;
  }[];
}

interface QuoteLeadTimeSource {
  delivery_time?: string | null;
  items?: readonly QuoteLeadTimeItemSource[] | null;
}

/**
 * Traduz o orçamento persistido para a entrada do cálculo de prazo. Item sem
 * `product_id` continua na lista: o hook conta os não vinculados e o card avisa
 * que eles ficaram fora do cálculo.
 */
export function buildQuoteLeadTimeSnapshot(quote: QuoteLeadTimeSource): QuoteLeadTimeSnapshot {
  const requestedDate = parseRequestedDeliveryDate(quote.delivery_time);
  const selector = parseSelectorDeliveryTime(quote.delivery_time);
  const items: LeadTimeQuoteItemInput[] = (quote.items ?? []).map((item) => ({
    productId: item.product_id ? String(item.product_id) : null,
    quantity: item.quantity,
    personalizations: (item.personalizations ?? []).map((p) => ({
      techniqueId: p.technique_id ? String(p.technique_id) : null,
      locationCode: p.location_code ?? null,
      quantity:
        typeof p.personalized_quantity === 'number' && p.personalized_quantity > 0
          ? p.personalized_quantity
          : null,
    })),
  }));

  return {
    mode: requestedDate === null ? 'prazo' : 'data',
    requestedDate,
    estimatedDeliveryDays: selector?.days ?? null,
    items,
  };
}