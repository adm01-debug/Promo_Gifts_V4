import {
  type KitItem,
  type KitPersonalization,
  getKitItemLineId,
  normalizeKitItemLine,
} from './types';

/**
 * Swaps one kit line for another product while preserving the source quantity.
 *
 * Replacing used to be `removeItem(old)` followed by `addItem(new)`, which reset a
 * 10-unit line to 1 unit.
 */
export function replaceKitItemLine(items: KitItem[], oldItemId: string, newItem: KitItem): KitItem[] {
  const index = items.findIndex((item) => getKitItemLineId(item) === oldItemId);
  if (index < 0) return items;

  const preservedQuantity = Math.max(1, items[index].quantity);
  const next = [...items];
  next[index] = normalizeKitItemLine({ ...newItem, quantity: preservedQuantity });
  return next;
}

/**
 * Carries the artwork configuration from the replaced line to the new line key,
 * so the seller does not lose technique, colors and dimensions on a swap.
 */
export function carryPersonalizationToReplacement(
  personalization: KitPersonalization,
  oldItemId: string,
  newItem: KitItem,
): KitPersonalization {
  const carried = personalization.items[oldItemId];
  if (!carried) return personalization;

  const newLineId = getKitItemLineId(normalizeKitItemLine(newItem));
  const { [oldItemId]: _replaced, ...rest } = personalization.items;
  return { ...personalization, items: { ...rest, [newLineId]: carried } };
}