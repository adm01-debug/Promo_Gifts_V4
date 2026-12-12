import {
  type CompatibilityResult,
  type KitBox,
  type KitItem,
  type KitPersonalization,
  getKitItemLineId,
  normalizeKitItemLine,
} from './types';
import { checkItemFits } from './volume-calculator';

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
