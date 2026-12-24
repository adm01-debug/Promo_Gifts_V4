import { describe, it, expect } from 'vitest';
import { buildSupplierCostTiers, selectSupplierCostTier } from '../supplierCostTier';

// SPOT (dados reais de produção, 08/12/2026): faixas 1 / 11 / 510 / 1050 / 2550.
const spot = {
  min_qty_1: 1,
  cost_price_1: 17.36,
  min_qty_2: 11,
  cost_price_2: 16.84,
  min_qty_3: 510,
  cost_price_3: 16.17,
  min_qty_4: 1050,
  cost_price_4: 16.17,
  min_qty_5: 2550,
  cost_price_5: 16.1,
};

const found = (tiers: ReturnType<typeof buildSupplierCostTiers>, qty: number) => {
  const r = selectSupplierCostTier(tiers, qty);
  return r.status === 'found' ? r.tier.cost : r.reason;
};

describe('buildSupplierCostTiers', () => {
  it('lê as 5 faixas da SPOT em ordem de quantidade', () => {
    const tiers = buildSupplierCostTiers(spot);
    expect(tiers.map((t) => t.minQty)).toEqual([1, 11, 510, 1050, 2550]);
  });

  it('ordena faixas fora de ordem', () => {
    const tiers = buildSupplierCostTiers({
      min_qty_1: 500,
      cost_price_1: 4,
      min_qty_2: 100,
      cost_price_2: 5,
    });
    expect(tiers.map((t) => t.minQty)).toEqual([100, 500]);
  });

  it('Só Marcas: preço sem quantidade (cost_price_2 sem min_qty_2) NÃO vira faixa', () => {
    const tiers = buildSupplierCostTiers({ min_qty_1: 25, cost_price_1: 10, cost_price_2: 12 });
    expect(tiers).toEqual([{ minQty: 25, cost: 10 }]);
  });

  it('faixa sem preço, com zero ou negativo é ignorada', () => {
    const tiers = buildSupplierCostTiers({
      min_qty_1: 1,
      cost_price_1: 0,
      min_qty_2: 10,
      cost_price_2: null,
      min_qty_3: 20,
      cost_price_3: -1,
      min_qty_4: 0,
      cost_price_4: 5,
    });
    expect(tiers).toEqual([]);
  });
});

describe('selectSupplierCostTier — bordas das faixas da SPOT', () => {
  const tiers = buildSupplierCostTiers(spot);

  it.each([
    [1, 17.36],
    [10, 17.36],
    [11, 16.84],
    [509, 16.84],
    [510, 16.17],
    [1049, 16.17],
    [1050, 16.17],
    [2549, 16.17],
    [2550, 16.1],
    [100000, 16.1],
  ])('quantidade %i usa o custo %d', (qty, cost) => {
    expect(found(tiers, qty)).toBe(cost);
  });

  it.each([[0], [-5], [1.5], [Number.NaN]])(
    'quantidade inválida %s vira preço a confirmar',
    (q) => {
      expect(found(tiers, q)).toBe('invalid_quantity');
    },
  );
});

describe('selectSupplierCostTier — Só Marcas (quantidade de referência)', () => {
  const tiers = buildSupplierCostTiers({ min_qty_1: 25, cost_price_1: 10 });

  it('abaixo da referência: preço a confirmar, nunca o preço da referência', () => {
    expect(found(tiers, 24)).toBe('below_first_tier');
    expect(found(tiers, 1)).toBe('below_first_tier');
  });

  it('na referência e acima: usa o preço da referência', () => {
    expect(found(tiers, 25)).toBe(10);
    expect(found(tiers, 500)).toBe(10);
  });
});

describe('selectSupplierCostTier — casos gerais', () => {
  it('sem faixas: preço a confirmar (no_tiers)', () => {
    expect(found([], 100)).toBe('no_tiers');
  });

  it('empate de quantidade mínima: vale o menor custo', () => {
    const r = selectSupplierCostTier(
      [
        { minQty: 10, cost: 5 },
        { minQty: 10, cost: 4 },
      ],
      10,
    );
    expect(r).toEqual({ status: 'found', tier: { minQty: 10, cost: 4 } });
  });

  it('devolve o objeto da faixa original (preserva campos extras)', () => {
    const row = { minQty: 10, cost: 3, label: 'x' };
    const r = selectSupplierCostTier([row], 10);
    expect(r.status === 'found' && r.tier).toBe(row);
  });
});
