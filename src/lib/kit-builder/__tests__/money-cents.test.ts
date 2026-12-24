import { describe, expect, it } from 'vitest';
import { fromCents, roundMoney, toCents } from '../money';
import { calculateTotalKitPrice, generatePriceBreakdown } from '../price-calculator';
import type { KitBox, KitItem, KitPersonalization } from '../types';

/**
 * P0 #50 (auditoria 2026-11-28): o kit somava floats crus e arredondava só no
 * fim, enquanto `fn_kit_quote_assert_server_price` arredonda cada linha com
 * `round(numeric, 2)` e recusa divergência de 1 centavo no total.
 */

/** Centavos de um decimal exato em texto, meio centavo para longe do zero (round(numeric, 2)). */
function pgRoundCents(decimal: string): bigint {
  const negative = decimal.startsWith('-');
  const [int, frac = ''] = decimal.replace('-', '').split('.');
  const scaled = BigInt(int + frac.padEnd(3, '0').slice(0, 3));
  let cents = scaled / 10n;
  if (scaled % 10n >= 5n) cents += 1n;
  return negative ? -cents : cents;
}

/** Produto exato preço (texto, como o JSON leva) × quantidade inteira, em centavos arredondados. */
function pgLineCents(price: number, quantity: number): bigint {
  const [int, frac = ''] = String(price).split('.');
  const product = BigInt(int + frac) * BigInt(quantity);
  const text = product.toString().padStart(frac.length + 1, '0');
  const cut = text.length - frac.length;
  return pgRoundCents(frac.length ? `${text.slice(0, cut)}.${text.slice(cut)}` : text);
}

/** O que o kit fazia antes: soma de floats crus e arredondamento só no fim. */
function legacySubtotal(
  box: KitBox | null,
  items: KitItem[],
  personalizationTotals: number[],
  kitQuantity: number,
): number {
  const boxPrice = box ? box.price * kitQuantity : 0;
  const itemsPrice = items.reduce((t, i) => t + i.price * i.quantity, 0) * kitQuantity;
  const personalizationPrice = personalizationTotals.reduce((t, v) => t + v, 0);
  const productsPrice = Math.round((boxPrice + itemsPrice) * 100) / 100;
  return Math.round((productsPrice + personalizationPrice) * 100) / 100;
}

function makeItem(id: string, price: number, quantity: number): KitItem {
  return {
    id,
    name: id,
    sku: id,
    imageUrl: null,
    price,
    width: 1,
    height: 1,
    depth: 1,
    volume: 1,
    quantity,
  } as KitItem;
}

const box: KitBox = {
  id: 'box',
  name: 'Caixa',
  sku: 'CX',
  imageUrl: null,
  price: 4.35,
  internalWidth: 20,
  internalHeight: 10,
  internalDepth: 15,
  internalVolume: 3000,
};

const noPersonalization: KitPersonalization = { box: { enabled: false }, items: {} };

describe('toCents / fromCents / roundMoney', () => {
  it('remove o ruído binário e arredonda meio centavo para longe do zero', () => {
    expect(toCents(0.1 * 3)).toBe(30);
    expect(toCents(1.115 * 3)).toBe(335); // 3.3449999999999998 em float
    expect(toCents(1.005)).toBe(101);
    expect(toCents(2.675)).toBe(268);
    expect(toCents(0.335 + 0.335)).toBe(67);
    expect(toCents(-1.005)).toBe(-101);
    expect(toCents(-2.675)).toBe(-268);
    expect(Object.is(toCents(-0.004), 0)).toBe(true);
    expect(toCents(1e-7)).toBe(0);
    expect(toCents(99_999_999.99)).toBe(9_999_999_999);
    expect(fromCents(335)).toBe(3.35);
    expect(roundMoney(1.115 * 3)).toBe(3.35);
  });

  it('recusa valor não finito', () => {
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => roundMoney(Number.NEGATIVE_INFINITY)).toThrow(RangeError);
  });

  it('bate com round(numeric, 2) do Postgres em todos os milésimos de 0 a 20', () => {
    for (let m = 0; m <= 20_000; m += 1) {
      const decimal = (m / 1000).toFixed(3);
      expect(toCents(Number(decimal))).toBe(Number(pgRoundCents(decimal)));
      expect(toCents(-Number(decimal))).toBe(-Number(pgRoundCents(decimal)) || 0);
    }
  });
});

describe('calculateTotalKitPrice em centavos', () => {
  it('soma longa: 1000 linhas de 0,10 × 3 dão 300,00 exatos', () => {
    const items = Array.from({ length: 1000 }, (_, i) => makeItem(`i${i}`, 0.1, 3));
    const pricing = calculateTotalKitPrice(null, items, noPersonalization, 1);
    expect(pricing.itemsPrice).toBe(300);
    expect(pricing.subtotal).toBe(300);
    expect(pricing.total).toBe(300);
  });

  it('não muda o total exibido hoje para preços em centavos e personalização em centavos', () => {
    let seed = 20261201;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let run = 0; run < 500; run += 1) {
      const kitQuantity = 1 + Math.floor(rand() * 500);
      const items = Array.from({ length: 1 + Math.floor(rand() * 8) }, (_, i) =>
        makeItem(`i${i}`, Math.floor(rand() * 20_000) / 100, 1 + Math.floor(rand() * 5)),
      );
      const kitBox = { ...box, price: Math.floor(rand() * 2_000) / 100 };
      const boxPersonalization = Math.floor(rand() * 50_000) / 100;
      const personalization: KitPersonalization = {
        box: {
          enabled: true,
          totalPrice: boxPersonalization,
          pricedQuantity: kitQuantity,
          estimatedPrice: 1,
        },
        items: {},
      };
      const pricing = calculateTotalKitPrice(kitBox, items, personalization, kitQuantity);
      expect(pricing.subtotal).toBe(
        legacySubtotal(kitBox, items, [boxPersonalization], kitQuantity),
      );
    }
  });

  it('paridade com fn_kit_quote_assert_server_price quando a personalização tem fração de centavo', () => {
    const items = [makeItem('a', 1.15, 1), makeItem('b', 2.5, 1)];
    const personalization: KitPersonalization = {
      box: { enabled: true, estimatedPrice: 0.335 },
      items: {
        a: { enabled: true, estimatedPrice: 0.335 },
        b: { enabled: true, estimatedPrice: 0.335 },
      },
    };
    const kitQuantity = 1;
    const pricing = calculateTotalKitPrice(box, items, personalization, kitQuantity);

    // Servidor: round(preço × qtd, 2) + round(personalization_cost, 2) por linha.
    const serverCents =
      pgLineCents(box.price, kitQuantity) +
      pgRoundCents('0.335') +
      items.reduce((t, i) => t + pgLineCents(i.price, i.quantity) + pgRoundCents('0.335'), 0n);

    expect(BigInt(toCents(pricing.total))).toBe(serverCents);
    expect(pricing.total).toBe(9.02);
    // O cálculo anterior dava 9,01 e o servidor recusava o orçamento.
    expect(legacySubtotal(box, items, [0.335, 0.335, 0.335], kitQuantity)).toBe(9.01);
  });

  it('o breakdown mostra cada linha já arredondada ao centavo', () => {
    const items = [makeItem('a', 1.115, 3)];
    const breakdown = generatePriceBreakdown(null, items, noPersonalization, 1);
    expect(breakdown[0].totalPrice).toBe(3.35);
  });

  it('valor não finito continua propagando NaN na exibição em vez de lançar', () => {
    const items = [makeItem('a', Number.NaN, 1)];
    expect(() => calculateTotalKitPrice(null, items, noPersonalization, 1)).not.toThrow();
    expect(calculateTotalKitPrice(null, items, noPersonalization, 1).total).toBeNaN();
  });
});
