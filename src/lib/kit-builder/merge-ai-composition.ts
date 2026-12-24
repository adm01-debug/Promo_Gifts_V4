import {
  type CompatibilityResult,
  type KitBox,
  type KitItem,
  getKitItemLineId,
  normalizeKitItemLine,
} from './types';

export interface MergeAICompositionResult {
  items: KitItem[];
  applied: KitItem[];
  skipped: Array<{ item: KitItem; reason: string }>;
}

/**
 * Merges an AI-suggested composition into the kit the seller already built.
 *
 * The dialog used to offer only "replace everything", so a seller who asked for
 * a suggestion lost the composition he had. This keeps what is already in the
 * kit and appends only the suggested lines that still fit the current box.
 */
export function mergeAICompositionIntoKit(
  currentItems: KitItem[],
  suggestedItems: KitItem[],
  box: KitBox | null,
  fits: (item: KitItem, others: KitItem[], quantity: number) => CompatibilityResult,
): MergeAICompositionResult {
  const items = [...currentItems];
  const applied: KitItem[] = [];
  const skipped: MergeAICompositionResult['skipped'] = [];

  for (const candidate of suggestedItems) {
    const normalized = normalizeKitItemLine({ ...candidate, quantity: 1 });
    const existingIndex = items.findIndex(
      (item) => getKitItemLineId(item) === getKitItemLineId(normalized),
    );

    if (existingIndex >= 0) {
      const nextQuantity = items[existingIndex].quantity + 1;
      const others = items.filter((_, index) => index !== existingIndex);
      const result = box ? fits(items[existingIndex], others, nextQuantity) : { fits: true };

      if (!result.fits) {
        skipped.push({ item: normalized, reason: result.reason || 'Não cabe no espaço restante.' });
        continue;
      }
      items[existingIndex] = { ...items[existingIndex], quantity: nextQuantity };
      applied.push(items[existingIndex]);
      continue;
    }

    const result = box ? fits(normalized, items, 1) : { fits: true };
    if (!result.fits) {
      skipped.push({ item: normalized, reason: result.reason || 'Não cabe no espaço restante.' });
      continue;
    }
    items.push(normalized);
    applied.push(normalized);
  }

  return { items, applied, skipped };
}