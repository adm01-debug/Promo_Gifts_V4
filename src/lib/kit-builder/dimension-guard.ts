/**
 * Capacidade (ml) não é medida (cm). Um 500 na altura de um squeeze de 500 ml é o
 * volume digitado no campo errado: a medida passa a ser desconhecida em vez de
 * reprovar o encaixe com um item de 5 metros.
 */
import type { ExternalProductForKit } from './types';

/** Abaixo disto a coincidência entre ml e cm é plausível (um pote de 10 ml). */
const MIN_SUSPECT_CAPACITY_ML = 50;

export function dropCapacityAsMeasure(product: ExternalProductForKit): ExternalProductForKit {
  const capacity = product.capacity_ml;
  if (!capacity || capacity < MIN_SUSPECT_CAPACITY_ML) return product;

  const keep = <T>(value: T) => (value === capacity ? undefined : value);
  const dimensions =
    product.dimensions && typeof product.dimensions === 'object'
      ? {
          ...product.dimensions,
          height_cm: keep(product.dimensions.height_cm),
          length_cm: keep(product.dimensions.length_cm),
          width_cm: keep(product.dimensions.width_cm),
        }
      : product.dimensions;

  return {
    ...product,
    dimensions,
    height_cm: keep(product.height_cm),
    length_cm: keep(product.length_cm),
    width_cm: keep(product.width_cm),
  };
}
