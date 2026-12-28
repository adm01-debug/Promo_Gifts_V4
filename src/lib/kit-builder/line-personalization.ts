/**
 * Kit salvo antigo chaveia a gravação pelo id do produto; hoje a chave é a
 * linha. A antiga sai depois de copiada, senão a gravação é contada duas vezes.
 */
import { getKitItemLineId, type KitItem, type KitPersonalization } from './types';

export function toLinePersonalization(
  personalization: KitPersonalization | undefined,
  items: readonly KitItem[],
): KitPersonalization {
  const base = personalization || { box: { enabled: false }, items: {} };
  const byLine = { ...base.items };
  const legacyKeys = new Set<string>();
  for (const item of items) {
    const lineId = getKitItemLineId(item);
    const legacy = base.items[item.id];
    if (lineId === item.id || !legacy) continue;
    byLine[lineId] ??= legacy;
    legacyKeys.add(item.id);
  }
  for (const key of legacyKeys) delete byLine[key];
  return { ...base, items: byLine };
}
