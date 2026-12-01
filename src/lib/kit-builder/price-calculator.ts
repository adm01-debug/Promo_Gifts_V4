/**
 * Kit Builder - Price Calculator
 * Cálculos de preço para kits
 */

import { getKitItemLineId, type KitItem, type KitBox, type KitPersonalization } from './types';

function personalizationTotal(
  personalization: KitPersonalization['box'],
  quantity: number,
): number {
  if (!personalization.enabled || quantity <= 0) return 0;
  if (
    personalization.pricedQuantity === quantity &&
    Number.isFinite(personalization.totalPrice) &&
    (personalization.totalPrice ?? -1) >= 0
  ) {
    return personalization.totalPrice ?? 0;
  }
  if (
    Number.isFinite(personalization.estimatedPrice) &&
    (personalization.estimatedPrice ?? -1) >= 0
  ) {
    return (personalization.estimatedPrice ?? 0) * quantity;
  }
  return 0;
}

/**
 * Personalização habilitada sem preço positivo resolvido. `personalizationTotal`
 * devolve 0 nesse caso e o total pareceria firme sem o custo da gravação.
 */
function isPersonalizationUnpriced(
  personalization: KitPersonalization['box'] | undefined,
  quantity: number,
): boolean {
  if (!personalization?.enabled || quantity <= 0) return false;
  return !(personalizationTotal(personalization, quantity) > 0);
}

/**
 * Indica se toda personalização habilitada no kit já tem preço. Falso enquanto
 * o preço da gravação não chegou (ou veio inválido): o total não é firme.
 */
function isKitPersonalizationPriced(
  personalization: KitPersonalization,
  items: KitItem[],
  quantity = 1,
): boolean {
  if (isPersonalizationUnpriced(personalization.box, quantity)) return false;
  return !items.some((item) =>
    isPersonalizationUnpriced(
      personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id],
      item.quantity * quantity,
    ),
  );
}

// ============================================
// CÁLCULOS DE PREÇO
// ============================================

/**
 * Calcula o preço total da caixa
 */
export function calculateBoxPrice(box: KitBox | null, quantity = 1): number {
  if (!box) return 0;
  return box.price * quantity;
}

/**
 * Calcula o preço total dos itens
 */
export function calculateItemsPrice(items: KitItem[]): number {
  return items.reduce((total, item) => {
    return total + item.price * item.quantity;
  }, 0);
}

/**
 * Calcula o preço estimado de personalização
 */
export function calculatePersonalizationPrice(
  personalization: KitPersonalization,
  items: KitItem[],
  quantity = 1,
): number {
  let total = 0;

  // Personalização da caixa
  total += personalizationTotal(personalization.box, quantity);

  // Personalização dos itens
  items.forEach((item) => {
    const itemPersonalization =
      personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id];
    if (itemPersonalization)
      total += personalizationTotal(itemPersonalization, item.quantity * quantity);
  });

  return total;
}

/**
 * Calcula o preço total do kit
 */
export function calculateTotalKitPrice(
  box: KitBox | null,
  items: KitItem[],
  personalization: KitPersonalization,
  kitQuantity = 1,
): {
  boxPrice: number;
  itemsPrice: number;
  /** Caixa + itens, sem personalizacao. E o valor da linha "Produtos". */
  productsPrice: number;
  personalizationPrice: number;
  /** Falso quando há personalização habilitada sem preço: os totais não são firmes. */
  personalizationPriced: boolean;
  /** Inclui a personalizacao — e o que o banco grava em quotes.subtotal. */
  subtotal: number;
  total: number;
  unitPrice: number;
} {
  const boxPrice = calculateBoxPrice(box, kitQuantity);
  const itemsPricePerKit = calculateItemsPrice(items);
  const itemsPrice = itemsPricePerKit * kitQuantity;
  const personalizationPrice = calculatePersonalizationPrice(personalization, items, kitQuantity);

  // ACH-092 (etapa 114): o subtotal inclui a personalizacao, que e exatamente o
  // que fn_quotes_recalc_subtotal_from_items grava em quotes.subtotal
  // (SUM(quantity * unit_price + personalization_cost)). Antes ele mostrava
  // caixa + itens e o banco regravava com a personalizacao, entao o numero que o
  // vendedor via ao montar o kit nao era o numero salvo.
  const productsPrice = Math.round((boxPrice + itemsPrice) * 100) / 100;
  const subtotal = Math.round((productsPrice + personalizationPrice) * 100) / 100;
  const total = subtotal;
  const unitPrice = kitQuantity > 0 ? Math.round((total / kitQuantity) * 100) / 100 : 0;

  return {
    boxPrice,
    itemsPrice,
    productsPrice,
    personalizationPrice,
    personalizationPriced: isKitPersonalizationPriced(personalization, items, kitQuantity),
    subtotal,
    total,
    unitPrice,
  };
}

/**
 * Calcula economia em relação à compra individual
 */
export function calculateSavings(
  kitPrice: number,
  individualItemsPrice: number,
): {
  amount: number;
  percent: number;
} {
  const amount = individualItemsPrice - kitPrice;
  const percent = individualItemsPrice > 0 ? (amount / individualItemsPrice) * 100 : 0;

  return {
    amount: Math.max(0, amount),
    percent: Math.max(0, percent),
  };
}

// ============================================
// FORMATAÇÃO
// ============================================

// Import + re-export from centralized format module
import { formatCurrency } from '@/lib/format';
export { formatCurrency };

/**
 * Formata preço por unidade
 */
export function formatUnitPrice(total: number, quantity: number): string {
  if (quantity === 0) return formatCurrency(0);
  return `${formatCurrency(total / quantity)}/un`;
}

// ============================================
// BREAKDOWN DO PREÇO
// ============================================

export interface PriceBreakdownItem {
  label: string;
  quantity?: number;
  unitPrice: number;
  totalPrice: number;
  isPersonalization?: boolean;
  /** Commercial floor considered by the RPC; it is not an additive charge. */
  setupFloor?: number;
}

/**
 * Gera breakdown detalhado do preço
 */
export function generatePriceBreakdown(
  box: KitBox | null,
  items: KitItem[],
  personalization: KitPersonalization,
  kitQuantity = 1,
): PriceBreakdownItem[] {
  const breakdown: PriceBreakdownItem[] = [];

  // Caixa
  if (box) {
    breakdown.push({
      label: `Caixa: ${box.name}`,
      quantity: kitQuantity,
      unitPrice: box.price,
      totalPrice: box.price * kitQuantity,
    });

    // Personalização da caixa
    const boxPersonalizationTotal = personalizationTotal(personalization.box, kitQuantity);
    if (boxPersonalizationTotal > 0) {
      breakdown.push({
        label: `↳ Gravação: ${personalization.box.techniqueName || 'Personalização'}`,
        quantity: kitQuantity,
        unitPrice: personalization.box.estimatedPrice ?? 0,
        totalPrice: boxPersonalizationTotal,
        isPersonalization: true,
        setupFloor: personalization.box.setupCost,
      });
    }
  }

  // Itens
  items.forEach((item) => {
    const totalQty = item.quantity * kitQuantity;
    breakdown.push({
      label: item.name,
      quantity: totalQty,
      unitPrice: item.price,
      totalPrice: item.price * totalQty,
    });

    // Personalização do item
    const itemPersonalization =
      personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id];
    const itemPersonalizationTotal = itemPersonalization
      ? personalizationTotal(itemPersonalization, totalQty)
      : 0;
    if (itemPersonalization && itemPersonalizationTotal > 0) {
      breakdown.push({
        label: `↳ Gravação: ${itemPersonalization.techniqueName || 'Personalização'}`,
        quantity: totalQty,
        unitPrice: itemPersonalization.estimatedPrice ?? 0,
        totalPrice: itemPersonalizationTotal,
        isPersonalization: true,
        setupFloor: itemPersonalization.setupCost,
      });
    }
  });

  return breakdown;
}
