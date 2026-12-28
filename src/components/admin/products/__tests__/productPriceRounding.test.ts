import { describe, it, expect } from 'vitest';
import { suggestedSalePrice, toSafeCostPrice } from '../productPriceRounding';

describe('arredondamento de preço do cadastro de produto', () => {
  it('preço sugerido leva o meio centavo para cima, como o Postgres', () => {
    // 1,15 × 1,5 = 1,7249999999999999 em binário; no banco é 1,725 → 1,73.
    expect(suggestedSalePrice(1.15, 50)).toBe(1.73);
  });

  it('custo gravado leva o meio centavo para cima', () => {
    expect(toSafeCostPrice(2.675)).toBe(2.68);
    expect(toSafeCostPrice(0.005)).toBe(0.01);
  });

  it('custo sem valor positivo não é enviado', () => {
    expect(toSafeCostPrice(0.001)).toBeNull();
    expect(toSafeCostPrice(Number.NaN)).toBeNull();
    expect(toSafeCostPrice(undefined)).toBeNull();
  });
});
