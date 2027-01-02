/**
 * Lógica pura de cálculos para o módulo de Orçamentos.
 * Segue os princípios de Imutabilidade e SRP (Single Responsibility Principle).
 */

import { discountAmountFor } from '@/lib/money';

export interface QuoteItemCalculationParams {
  quantity: number;
  unitPrice: number;
  personalizations?: Array<{ total_cost?: number }>;
  discountAmount?: number;
  discountPercentage?: number;
}

/**
 * Utilitário para arredondamento monetário de 2 casas decimais (Half-up).
 */
export const round2 = (n: number | null | undefined): number => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
};

/**
 * Calcula o total de personalizações de um item.
 */
export const calculateItemPersonalizationTotal = (
  item: Pick<QuoteItemCalculationParams, 'personalizations'>,
): number => {
  return (item.personalizations || []).reduce((sum, p) => sum + (p.total_cost || 0), 0);
};

/**
 * Calcula o total de um item (quantidade * preço + gravações) já com o desconto da
 * própria linha. Percentual tem precedência sobre valor, e o desconto nunca passa
 * do total do item. Mesma regra do banco (fn_quote_items_calc_subtotal).
 */
export const calculateItemTotal = (item: QuoteItemCalculationParams): number => {
  const bruto = round2(item.quantity * item.unitPrice + calculateItemPersonalizationTotal(item));
  const percent = Math.max(0, Math.min(100, item.discountPercentage || 0));
  const desconto =
    percent > 0
      ? Math.min(bruto, discountAmountFor(bruto, percent))
      : round2(Math.min(bruto, Math.max(0, item.discountAmount || 0)));
  return round2(bruto - desconto);
};

/**
 * Calcula o subtotal de uma lista de itens com arredondamento.
 */
export const calculateSubtotal = (items: QuoteItemCalculationParams[]): number => {
  if (!items || !Array.isArray(items)) return 0;
  return round2(items.reduce((sum, item) => sum + calculateItemTotal(item), 0));
};

/**
 * Margem real sobre o valor de venda: `(receita − custo) / receita`.
 * Receita = quantidade × preço de venda; custo = custo do produto (catálogo),
 * personalização e embalagem do item. Devolve `null` quando falta o custo do
 * produto em algum item: margem maior que a real é pior que nenhuma.
 */
export const calculateRealMarginPercent = (
  items: Array<{
    quantity: number;
    revenue: number;
    productCost?: number | null;
    personalizationCost?: number | null;
    packagingCost?: number | null;
  }>,
): number | null => {
  if (!Array.isArray(items)) return null;
  let revenue = 0;
  let cost = 0;
  for (const item of items) {
    const productCost = Number(item.productCost) || 0;
    if (productCost <= 0) return null;
    revenue += Number(item.revenue) || 0;
    cost +=
      productCost * (Number(item.quantity) || 0) +
      (Number(item.personalizationCost) || 0) +
      (Number(item.packagingCost) || 0);
  }
  return revenue > 0 ? round2(((revenue - cost) / revenue) * 100) : null;
};

/**
 * Aplica markup de negociação a um valor base com arredondamento.
 */
export const applyMarkup = (baseValue: number, markupPercent: number): number => {
  const safeMarkup = Math.min(50, Math.max(0, markupPercent || 0));
  if (safeMarkup <= 0) return round2(baseValue);
  return round2(baseValue * (1 + safeMarkup / 100));
};

/**
 * Calcula o valor absoluto do desconto com arredondamento.
 */
export const calculateDiscountAmount = (
  subtotal: number,
  discountType: 'amount' | 'percent',
  discountValue: number,
): number => {
  const safeValue = Math.max(0, discountValue || 0);
  const safeSubtotal = Math.max(0, subtotal || 0);
  if (discountType === 'percent') {
    if (!Number.isFinite(safeSubtotal)) return 0;
    return discountAmountFor(safeSubtotal, Math.min(100, safeValue));
  }
  return round2(Math.min(safeSubtotal, safeValue));
};

/**
 * Calcula o percentual de desconto real sobre o subtotal original (sem markup).
 * Essencial para fluxos de aprovação de alçada com arredondamento.
 */
export const calculateRealDiscountPercent = (
  realSubtotal: number,
  presentedSubtotal: number,
  discountAmount: number,
): number => {
  if (realSubtotal <= 0) return 0;
  const finalBeforeShipping = Math.max(0, presentedSubtotal - discountAmount);
  // SSOT: Arredondamento para 2 casas decimais no percentual; Math.max(0,...) evita negativo quando markup > desconto
  return round2(Math.max(0, ((realSubtotal - finalBeforeShipping) / realSubtotal) * 100));
};
