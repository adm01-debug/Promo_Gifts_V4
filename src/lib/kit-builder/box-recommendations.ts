import {
  calculateTotalItemsVolume,
  calculateUsableVolume,
  calculateVolumeUsagePercent,
  checkItemFits,
} from './volume-calculator';
import type { CompatibilityResult, KitBox, KitItem } from './types';

export type BoxRecommendationStatus = 'compatible' | 'incompatible' | 'inconclusive';

export interface BoxRecommendation {
  box: KitBox;
  status: BoxRecommendationStatus;
  compatibility: CompatibilityResult;
  usagePercent: number;
  availableVolume: number;
  /** Peso da composição em gramas; ausente se algum item não informa peso. */
  compositionWeight?: number;
}

/**
 * Evaluates the selected composition against one packaging option. It is a
 * conservative catalogue ranking, not a packing-layout proof: a compatible
 * result only means that the dimensions and usable-volume heuristics have
 * passed. Missing measurements remain explicitly inconclusive.
 */
export function evaluateBoxForItems(box: KitBox, items: KitItem[]): BoxRecommendation {
  const compositionWeight =
    items.length > 0 && items.every((item) => (item.weight ?? 0) > 0)
      ? items.reduce((total, item) => total + (item.weight ?? 0) * item.quantity, 0)
      : undefined;

  if (items.length === 0) {
    return {
      box,
      status: 'inconclusive',
      compatibility: {
        confidence: 'unknown',
        fits: true,
        reason: 'Adicione itens para calcular a compatibilidade da embalagem.',
      },
      usagePercent: 0,
      availableVolume: calculateUsableVolume(box),
    };
  }

  const positioned: KitItem[] = [];
  let hasUnverifiedCompatibility = box.dimensionsKnown === false;
  let hasUnknownMeasurements = box.dimensionsKnown === false;

  for (const item of items) {
    const compatibility = checkItemFits(item, box, positioned, item.quantity);
    if (!compatibility.fits) {
      return {
        box,
        status: 'incompatible',
        compatibility,
        usagePercent: calculateVolumeUsagePercent(
          calculateTotalItemsVolume(items),
          box.internalVolume,
        ),
        availableVolume: Math.max(0, calculateUsableVolume(box) - calculateTotalItemsVolume(items)),
        compositionWeight,
      };
    }
    hasUnverifiedCompatibility ||= compatibility.confidence !== 'verified';
    hasUnknownMeasurements ||= compatibility.confidence === 'unknown';
    positioned.push(item);
  }

  const totalVolume = calculateTotalItemsVolume(items);
  const usableVolume = calculateUsableVolume(box);
  const usagePercent = calculateVolumeUsagePercent(totalVolume, box.internalVolume);
  return {
    box,
    status: hasUnverifiedCompatibility ? 'inconclusive' : 'compatible',
    compatibility: hasUnverifiedCompatibility
      ? {
          confidence: hasUnknownMeasurements ? 'unknown' : 'estimated',
          fits: true,
          reason:
            'Há medidas ou um arranjo físico ainda não certificados; confira a embalagem antes de aprovar.',
          percentAfterAdd: usagePercent,
          volumeAfterAdd: totalVolume,
        }
      : {
          confidence: 'verified',
          fits: true,
          percentAfterAdd: usagePercent,
          volumeAfterAdd: totalVolume,
        },
    usagePercent,
    availableVolume: Math.max(0, usableVolume - totalVolume),
    compositionWeight,
  };
}

const STATUS_RANK: Record<BoxRecommendationStatus, number> = {
  compatible: 0,
  inconclusive: 1,
  incompatible: 2,
};

/**
 * Order recommendations deterministically: verified fits first, then
 * incomplete data, and finally incompatible options. Within a status:
 *
 * 1. a box whose useful load covers the composition wins over one that does not
 *    (an over-ceiling box is a recommendation the seller cannot ship);
 * 2. prefer a balanced usable-volume occupancy;
 * 3. then the lower sale price, and finally the name for a stable order.
 *
 * Weight is a tie-breaker only: a box without a registered ceiling is not
 * demoted, so missing data never pretends to be a negative fact.
 *
 * Stock is NOT part of the ranking because `KitBox` carries no stock field. The
 * catalogue stock check happens later, in `useKitStockValidation`, at the moment
 * the seller confirms the kit.
 */
export function rankBoxesForItems(boxes: KitBox[], items: KitItem[]): BoxRecommendation[] {
  const itemsWeightGrams = items.reduce(
    (total, item) => total + (item.weight ?? 0) * (item.quantity ?? 1),
    0,
  );

  const weightRank = (box: KitBox): number => {
    if (!Number.isFinite(box.maxWeight) || (box.maxWeight ?? 0) <= 0) return 1;
    return itemsWeightGrams <= box.maxWeight! ? 0 : 2;
  };

  return boxes
    .map((box) => evaluateBoxForItems(box, items))
    .sort((left, right) => {
      const statusDifference = STATUS_RANK[left.status] - STATUS_RANK[right.status];
      if (statusDifference !== 0) return statusDifference;
      const weightDifference = weightRank(left.box) - weightRank(right.box);
      if (weightDifference !== 0) return weightDifference;
      const occupancyDifference =
        Math.abs(left.usagePercent - 70) - Math.abs(right.usagePercent - 70);
      if (occupancyDifference !== 0) return occupancyDifference;
      return (
        left.box.price - right.box.price || left.box.name.localeCompare(right.box.name, 'pt-BR')
      );
    });
}
