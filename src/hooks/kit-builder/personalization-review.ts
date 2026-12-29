/**
 * Revisão da personalização do kit (P0 #48).
 *
 * A revisão só vale para o escopo confirmado: ativação, técnica, área, cores e medidas.
 * Mudou o escopo (pelo formulário, undo/redo ou backup) → volta a pendente. Preço
 * recalculado pela RPC não muda o escopo e não invalida a revisão.
 */
import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { getKitItemLineId, type KitItem } from '@/lib/kit-builder';
import type { KitItemPersonalization, KitPersonalization } from '@/lib/kit-builder/types';

const SCOPE_FIELDS = [
  'techniqueId',
  'positionCode',
  'positionName',
  'position',
  'colors',
  'width',
  'height',
] as const;

export function personalizationScopeChanged(
  previous: KitItemPersonalization | undefined,
  next: KitItemPersonalization | undefined,
): boolean {
  if (Boolean(previous?.enabled) !== Boolean(next?.enabled)) return true;
  if (!next?.enabled) return false;
  if (SCOPE_FIELDS.some((field) => previous?.[field] !== next[field])) return true;
  return (previous?.artworkColors ?? []).join('|') !== (next.artworkColors ?? []).join('|');
}

export function kitPersonalizationScopeChanged(
  previous: KitPersonalization,
  next: KitPersonalization,
): boolean {
  if (personalizationScopeChanged(previous.box, next.box)) return true;
  const lineIds = new Set([...Object.keys(previous.items), ...Object.keys(next.items)]);
  return [...lineIds].some((lineId) =>
    personalizationScopeChanged(previous.items[lineId], next.items[lineId]),
  );
}

interface ReviewState {
  reviewed: boolean;
  /** Já foi revisada alguma vez: o passo continua navegável (ex.: volta de "Trocar item"). */
  everReviewed: boolean;
}

const NOT_REVIEWED: ReviewState = { reviewed: false, everReviewed: false };

export function usePersonalizationReview(
  personalization: KitPersonalization,
  setPersonalization: Dispatch<SetStateAction<KitPersonalization>>,
  selectedItems: KitItem[],
) {
  const [review, setReview] = useState<ReviewState>(NOT_REVIEWED);

  const invalidateIf = useCallback((changed: boolean) => {
    if (!changed) return;
    setReview((current) => (current.reviewed ? { ...current, reviewed: false } : current));
  }, []);
  const markReviewed = useCallback(() => setReview({ reviewed: true, everReviewed: true }), []);
  const resetReview = useCallback(() => setReview(NOT_REVIEWED), []);

  /**
   * Trocar para uma tecnica com menos cores corta a paleta junto: sobrar cor
   * sem espaco na tecnica faria a arte ser recusada na producao.
   */
  const limitArtworkColors = (config: KitItemPersonalization): KitItemPersonalization => {
    const limite = Number.isFinite(config.colors) ? Number(config.colors) : 0;
    if (!config.artworkColors || limite <= 0) return config;
    if (config.artworkColors.length <= limite) return config;
    return { ...config, artworkColors: config.artworkColors.slice(0, limite) };
  };

  const setItemPersonalization = useCallback(
    (itemId: string, config: KitItemPersonalization) => {
      config = limitArtworkColors(config);
      const selectedItem =
        selectedItems.find((item) => getKitItemLineId(item) === itemId) ??
        selectedItems.find((item) => item.id === itemId);
      const canonicalLineId = selectedItem ? getKitItemLineId(selectedItem) : itemId;
      const previous = personalization.items[canonicalLineId] ?? personalization.items[itemId];
      invalidateIf(personalizationScopeChanged(previous, config));
      setPersonalization((prev) => ({
        ...prev,
        items: {
          ...prev.items,
          [canonicalLineId]: config,
        },
      }));
    },
    [selectedItems, personalization.items, invalidateIf, setPersonalization],
  );

  const setBoxPersonalization = useCallback(
    (config: KitItemPersonalization) => {
      config = limitArtworkColors(config);
      invalidateIf(personalizationScopeChanged(personalization.box, config));
      setPersonalization((prev) => ({ ...prev, box: config }));
    },
    [personalization.box, invalidateIf, setPersonalization],
  );

  /** Undo/redo e backup trocam a personalização inteira. */
  const replacePersonalization = useCallback(
    (next: KitPersonalization) => {
      invalidateIf(kitPersonalizationScopeChanged(personalization, next));
      setPersonalization(next);
    },
    [personalization, invalidateIf, setPersonalization],
  );

  return {
    personalizationReviewed: review.reviewed,
    personalizationEverReviewed: review.everReviewed,
    markReviewed,
    resetReview,
    setItemPersonalization,
    setBoxPersonalization,
    replacePersonalization,
  };
}
