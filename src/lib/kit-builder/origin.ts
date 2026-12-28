/** De onde o kit saiu: montado à mão, a partir de um modelo ou de sugestão da IA. */
import type { KitOrigin } from './types';

export const KIT_ORIGIN_LABELS: Record<KitOrigin, string> = {
  ai: 'Sugestão da IA',
  manual: 'Montagem manual',
  template: 'A partir de modelo',
};

export function parseKitOrigin(value: unknown): KitOrigin | undefined {
  return value === 'ai' || value === 'manual' || value === 'template' ? value : undefined;
}

/** Lê a origem gravada no rascunho; kit antigo não tem e não mostra nada. */
export function readKitOrigin(personalizationData: unknown): KitOrigin | undefined {
  if (typeof personalizationData !== 'object' || personalizationData === null) return undefined;
  if (!('__draft' in personalizationData)) return undefined;
  const draft = personalizationData.__draft;
  if (typeof draft !== 'object' || draft === null || !('origin' in draft)) return undefined;
  return parseKitOrigin(draft.origin);
}
