/**
 * Kit Builder - Price Calculator
 * Cálculos de preço para kits
 */

import { getKitItemLineId, type KitItem, type KitBox, type KitPersonalization } from './types';
import { fromCents, toCents } from './money';

/**
 * Centavos de uma linha, como o servidor arredonda. Valor não finito continua
 * propagando NaN (como antes) em vez de lançar dentro da renderização; o
 * payload do orçamento usa `toCents` direto e recusa.
 */
function lineCents(value: number): number {
  return Number.isFinite(value) ? toCents(value) : Number.NaN;
}

function personalizationTotal(
  personalization: KitPersonalization['box'] | null | undefined,
  quantity: number,
): number {
  // Rascunho persistido pode trazer `personalization.box` nulo: `useKitBuilder`
  // só aplica o default quando `data.personalization` inteiro e ausente
  // (useKitBuilder.ts:517), entao um snapshot com `{ box: null }` chegava aqui
  // e derrubava a renderizacao do Kit Builder.
  if (!personalization?.enabled || quantity <= 0) return 0;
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
  return fromCents(lineCents(box.price * quantity));
}

/**
 * Calcula o preço total dos itens. Cada linha (item × quantidade × kits) é
 * arredondada ao centavo antes da soma, como `fn_kit_quote_assert_server_price`.
 */
export function calculateItemsPrice(items: KitItem[], kitQuantity = 1): number {
  const cents = items.reduce((total, item) => {
    return total + lineCents(item.price * (item.quantity * kitQuantity));
  }, 0);
  return fromCents(cents);
}

/**
 * Calcula o preço estimado de personalização
 */
export function calculatePersonalizationPrice(
  personalization: KitPersonalization,
  items: KitItem[],
  quantity = 1,
): number {
  // Cada linha de personalização é arredondada ao centavo antes da soma, como o
  // servidor faz com `personalization_cost`.
  let total = 0;

  // Personalização da caixa
  total += lineCents(personalizationTotal(personalization.box, quantity));

  // Personalização dos itens
  items.forEach((item) => {
    const itemPersonalization =
      personalization.items[getKitItemLineId(item)] ?? personalization.items[item.id];
    if (itemPersonalization)
      total += lineCents(personalizationTotal(itemPersonalization, item.quantity * quantity));
  });

  return fromCents(total);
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
  const itemsPrice = calculateItemsPrice(items, kitQuantity);
  const personalizationPrice = calculatePersonalizationPrice(personalization, items, kitQuantity);

  // ACH-092 (etapa 114): o subtotal inclui a personalizacao, que e exatamente o
  // que fn_quotes_recalc_subtotal_from_items grava em quotes.subtotal
  // (SUM(quantity * unit_price + personalization_cost)). Antes ele mostrava
  // caixa + itens e o banco regravava com a personalizacao, entao o numero que o
  // vendedor via ao montar o kit nao era o numero salvo.
  // Parcelas já estão em centavos exatos: somar centavos inteiros não acumula
  // ruído de float.
  const productsPrice = fromCents(lineCents(boxPrice) + lineCents(itemsPrice));
  const subtotal = fromCents(lineCents(productsPrice) + lineCents(personalizationPrice));
  const total = subtotal;
  const unitPrice = kitQuantity > 0 ? fromCents(lineCents(total / kitQuantity)) : 0;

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
      totalPrice: calculateBoxPrice(box, kitQuantity),
    });

    // Personalização da caixa
    const boxPersonalizationTotal = personalizationTotal(personalization.box, kitQuantity);
    if (boxPersonalizationTotal > 0) {
      breakdown.push({
        label: `↳ Gravação: ${personalization.box.techniqueName || 'Personalização'}`,
        quantity: kitQuantity,
        unitPrice: personalization.box.estimatedPrice ?? 0,
        totalPrice: fromCents(lineCents(boxPersonalizationTotal)),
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
      totalPrice: fromCents(lineCents(item.price * totalQty)),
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
        totalPrice: fromCents(lineCents(itemPersonalizationTotal)),
        isPersonalization: true,
        setupFloor: itemPersonalization.setupCost,
      });
    }
  });

  return breakdown;
}
