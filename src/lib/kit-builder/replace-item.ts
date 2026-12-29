import {
  type CompatibilityResult,
  type KitBox,
  type KitItem,
  type KitPersonalization,
  getKitItemLineId,
  normalizeKitItemLine,
} from './types';
import { checkItemFits } from './volume-calculator';

const isPersonalizationConfigured = (config: KitPersonalization['items'][string]): boolean =>
  Boolean(config?.enabled || config?.techniqueName || config?.artworkUrl || config?.generatedMockupUrl);

/**
 * Swaps one kit line for another product while preserving the source quantity.
 *
 * Replacing used to be `removeItem(old)` followed by `addItem(new)`, which reset a
 * 10-unit line to 1 unit.
 */
export function replaceKitItemLine(
  items: KitItem[],
  oldItemId: string,
  newItem: KitItem,
): KitItem[] {
  const index = items.findIndex((item) => getKitItemLineId(item) === oldItemId);
  if (index < 0) return items;

  const preservedQuantity = Math.max(1, items[index].quantity);
  const next = [...items];
  next[index] = normalizeKitItemLine({ ...newItem, quantity: preservedQuantity });
  return next;
}

export interface ReplacementPriceSummary {
  quantity: number;
  previousUnitPrice: number;
  nextUnitPrice: number;
  /** Difference for the whole line, not per unit. */
  deltaTotal: number;
}

/**
 * Resumo do efeito no preco da troca de uma linha. Retorna null quando qualquer
 * lado tem preco desconhecido, para nao anunciar variacao inventada.
 */
export function summarizeReplacementPrice(
  previous: KitItem | undefined,
  next: KitItem,
): ReplacementPriceSummary | null {
  if (!previous || previous.priceKnown === false || next.priceKnown === false) return null;
  const quantity = Math.max(1, previous.quantity);
  const deltaTotal = (next.price - previous.price) * quantity;
  return {
    quantity,
    previousUnitPrice: previous.price,
    nextUnitPrice: next.price,
    deltaTotal,
  };
}

/**
 * Verifica se a troca cabe na caixa, com a quantidade da linha de origem.
 * Sem caixa escolhida a troca vale e a compatibilidade fica para depois.
 */
export function checkKitItemReplacement(
  items: KitItem[],
  box: KitBox | null,
  oldItemId: string,
  newItem: KitItem,
): CompatibilityResult {
  const existing = items.find((item) => getKitItemLineId(item) === oldItemId);
  if (!existing) {
    return { fits: false, reason: 'O item que seria substituído não está mais no kit.' };
  }
  if (!box) {
    return {
      fits: true,
      reason: 'Item substituído. A compatibilidade será validada após a escolha da caixa.',
    };
  }
  const quantity = Math.max(1, existing.quantity);
  const others = items.filter((item) => item !== existing);
  return checkItemFits(normalizeKitItemLine({ ...newItem, quantity }), box, others, quantity);
}

/**
 * O que a troca descarta quando o substituto nao aceita personalizacao.
 * `null` quando nao ha nada a perder (linha sem personalizacao, substituto compativel
 * ou a configuracao que viria e a mesma que ja esta na linha).
 */
export function describeItemSwapLoss(
  personalization: KitPersonalization,
  oldItemId: string,
  newItem: KitItem,
): string[] | null {
  const carried = personalization.items[oldItemId];
  if (!carried || !isPersonalizationConfigured(carried)) return null;
  if (newItem.allowsPersonalization !== false) return null;

  const lost: string[] = [];
  if (carried.techniqueName) lost.push(`Técnica: ${carried.techniqueName}`);
  if (carried.artworkUrl) lost.push('Arte anexada a esta linha');
  if (carried.generatedMockupUrl) lost.push('Mockup gerado');
  return lost.length > 0 ? lost : null;
}

/**
 * Leva a configuração de arte da linha trocada para a chave da nova linha.
 * Só leva quando o substituto aceita personalização; o mockup gerado é do
 * produto antigo e não vale para o novo, então é descartado.
 */
export function carryPersonalizationToReplacement(
  personalization: KitPersonalization,
  oldItemId: string,
  newItem: KitItem,
): KitPersonalization {
  const carried = personalization.items[oldItemId];
  if (!carried) return personalization;

  const { [oldItemId]: _replaced, ...rest } = personalization.items;
  if (newItem.allowsPersonalization === false) return { ...personalization, items: rest };

  const { generatedMockupUrl: _staleMockup, ...config } = carried;
  const newLineId = getKitItemLineId(normalizeKitItemLine(newItem));
  return { ...personalization, items: { ...rest, [newLineId]: config } };
}
