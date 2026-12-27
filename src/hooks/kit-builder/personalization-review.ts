/**
 * Revisão da personalização do kit (P0 #48).
 *
 * A revisão só vale para o escopo confirmado: ativação, técnica, área, cores e medidas.
 * Mudou o escopo (pelo formulário, undo/redo ou backup) → volta a pendente. Preço
 * recalculado pela RPC não muda o escopo e não invalida a revisão.
 */
import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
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

/** A paleta nunca passa da quantidade de cores que a técnica aceita. */
function trimPalette(config: KitItemPersonalization): KitItemPersonalization {
  const { artworkColors, colors } = config;
  if (!colors || !artworkColors || artworkColors.length <= colors) return config;
  return { ...config, artworkColors: artworkColors.slice(0, colors) };
}

const NOT_REVIEWED: ReviewState = { reviewed: false, everReviewed: false };

export function usePersonalizationReview(
  personalization: KitPersonalization,
  setPersonalization: Dispatch<SetStateAction<KitPersonalization>>,
  selectedItems: KitItem[],
  /** A etapa está na tela: continua navegável depois de sair dela (ex.: "Trocar item"). */
  visiting = false,
) {
  const [review, setReview] = useState<ReviewState>(NOT_REVIEWED);
  useEffect(() => {
    if (!visiting) return;
    setReview((current) => (current.everReviewed ? current : { ...current, everReviewed: true }));
  }, [visiting]);

  const invalidateIf = useCallback((changed: boolean) => {
    if (!changed) return;
    setReview((current) => (current.reviewed ? { ...current, reviewed: false } : current));
  }, []);
  const markReviewed = useCallback(() => setReview({ reviewed: true, everReviewed: true }), []);
  const resetReview = useCallback(() => setReview(NOT_REVIEWED), []);

  const setItemPersonalization = useCallback(
    (itemId: string, config: KitItemPersonalization) => {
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
          [canonicalLineId]: trimPalette(config),
        },
      }));
    },
    [selectedItems, personalization.items, invalidateIf, setPersonalization],
  );

  const setBoxPersonalization = useCallback(
    (config: KitItemPersonalization) => {
      invalidateIf(personalizationScopeChanged(personalization.box, config));
      setPersonalization((prev) => ({ ...prev, box: trimPalette(config) }));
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
