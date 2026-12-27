import { describe, expect, it } from 'vitest';
import {
  applyKitDiscount,
  findKitDiscountTier,
  findOverlappingTier,
  parseKitDiscountTiers,
  type KitDiscountTier,
} from '../quantity-discount';

const tier = (overrides: Partial<KitDiscountTier>): KitDiscountTier => ({
  id: 't1',
  kit_type: null,
  min_quantity: 100,
  percent: 5,
  active: true,
  valid_from: null,
  valid_until: null,
  ...overrides,
});

const query = { kitType: 'montado', kitQuantity: 200, today: '2026-12-27' } as const;

describe('findKitDiscountTier', () => {
  it('não inventa desconto sem faixa cadastrada ou abaixo da primeira', () => {
    expect(findKitDiscountTier([], query)).toBeNull();
    expect(findKitDiscountTier([tier({ min_quantity: 500 })], query)).toBeNull();
  });

  it('pega a maior faixa alcançada e ignora inativa e fora da vigência', () => {
    const tiers = [
      tier({ id: 'a', min_quantity: 50, percent: 2 }),
      tier({ id: 'b', min_quantity: 100, percent: 5 }),
      tier({ id: 'c', min_quantity: 200, percent: 9, active: false }),
      tier({ id: 'd', min_quantity: 150, percent: 9, valid_until: '2026-12-26' }),
      tier({ id: 'e', min_quantity: 160, percent: 9, valid_from: '2026-12-28' }),
    ];
    expect(findKitDiscountTier(tiers, query)?.id).toBe('b');
  });

  it('a faixa do tipo vale sobre a geral só depois de alcançada', () => {
    const tiers = [
      tier({ id: 'geral', min_quantity: 100 }),
      tier({ id: 'tipo', kit_type: 'montado', min_quantity: 500, percent: 8 }),
      tier({ id: 'outro', kit_type: 'simples', min_quantity: 10, percent: 30 }),
    ];
    expect(findKitDiscountTier(tiers, query)?.id).toBe('geral');
    expect(findKitDiscountTier(tiers, { ...query, kitQuantity: 1000 })?.id).toBe('tipo');
  });
});

describe('findOverlappingTier', () => {
  const saved = [tier({ valid_from: '2027-01-01', valid_until: '2027-01-31' })];

  it('recusa mesma quantidade e grupo com vigência cruzada', () => {
    expect(findOverlappingTier(saved, tier({ id: 'novo' }))?.id).toBe('t1');
  });

  it('aceita período separado, outro tipo, outra quantidade ou faixa inativa', () => {
    expect(findOverlappingTier(saved, tier({ id: 'n', valid_from: '2027-02-01' }))).toBeNull();
    expect(findOverlappingTier(saved, tier({ id: 'n', kit_type: 'montado' }))).toBeNull();
    expect(findOverlappingTier(saved, tier({ id: 'n', min_quantity: 200 }))).toBeNull();
    expect(findOverlappingTier(saved, tier({ id: 'n', active: false }))).toBeNull();
    expect(findOverlappingTier(saved, tier({}))).toBeNull();
  });
});

describe('applyKitDiscount', () => {
  it('sem teto aplica a faixa inteira com o arredondamento do banco', () => {
    expect(applyKitDiscount(123.45, 7.5, null)).toMatchObject({
      percent: 7.5,
      amount: 9.26,
      total: 114.19,
      limitedBySeller: false,
    });
  });

  it('não passa do limite percentual nem da alçada em reais do vendedor', () => {
    expect(applyKitDiscount(1000, 8, { maxPercent: 5, maxAmount: null })).toMatchObject({
      percent: 5,
      amount: 50,
      limitedBySeller: true,
    });
    expect(applyKitDiscount(1000, 8, { maxPercent: 10, maxAmount: 33.33 })).toMatchObject({
      percent: 3.33,
      amount: 33.3,
    });
    expect(applyKitDiscount(1000, 8, { maxPercent: 0, maxAmount: null }).total).toBe(1000);
  });
});

describe('parseKitDiscountTiers', () => {
  it('descarta entrada ilegível em vez de virar desconto', () => {
    expect(parseKitDiscountTiers(null)).toEqual([]);
    expect(
      parseKitDiscountTiers({ tiers: [tier({}), { ...tier({}), percent: '90' }, 'x'] }),
    ).toEqual([tier({})]);
  });
});
