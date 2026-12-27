/**
 * Preço do kit: tela x banco, por tabela de casos.
 *
 * `fn_kit_quote_assert_server_price` soma, linha a linha,
 * `round(sale_price * quantidade, 2) + round(personalization_cost, 2)` e recusa
 * o orçamento se o total diferir em 1 centavo. A caixa entra como uma linha com
 * quantidade igual ao número de kits.
 *
 * Os valores esperados foram calculados pelo próprio Postgres (essa expressão,
 * em numeric) para as mesmas linhas.
 */
import { describe, expect, it } from 'vitest';
import { calculateTotalKitPrice } from '../price-calculator';
import type { KitBox, KitItem, KitPersonalization } from '../types';

interface Line {
  price: number;
  perKit: number;
  /** `personalization_cost` da linha inteira. */
  engraving?: number;
}

interface Case {
  name: string;
  kits: number;
  box?: { price: number; engraving?: number };
  items: Line[];
  server: { products: number; engraving: number; total: number };
}

const CASES: Case[] = [
  {
    name: 'gravação com fração de centavo em cada linha',
    kits: 1,
    box: { price: 4.35, engraving: 0.335 },
    items: [
      { price: 1.15, perKit: 1, engraving: 0.335 },
      { price: 2.5, perKit: 1, engraving: 0.335 },
    ],
    server: { products: 8, engraving: 1.02, total: 9.02 },
  },
  {
    name: 'preço de catálogo com meio centavo',
    kits: 1,
    items: [
      { price: 1.005, perKit: 1 },
      { price: 2.675, perKit: 1 },
      { price: 0.615, perKit: 1 },
    ],
    server: { products: 4.31, engraving: 0, total: 4.31 },
  },
  {
    name: 'vários kits multiplicam antes de arredondar',
    kits: 7,
    items: [
      { price: 3.995, perKit: 1 },
      { price: 1.115, perKit: 3 },
      { price: 0.005, perKit: 1 },
    ],
    server: { products: 51.43, engraving: 0, total: 51.43 },
  },
  {
    name: 'tiragem grande com preço de 4 casas',
    kits: 500,
    items: [
      { price: 12.9, perKit: 1, engraving: 61.7 },
      { price: 0.3333, perKit: 3, engraving: 0.75 },
      { price: 7.77, perKit: 2, engraving: 1234.565 },
    ],
    server: { products: 14719.95, engraving: 1297.02, total: 16016.97 },
  },
  {
    name: 'frações repetidas não se somam antes do arredondamento',
    kits: 1,
    items: [
      { price: 0.1, perKit: 3, engraving: 0.005 },
      { price: 0.1, perKit: 3, engraving: 0.005 },
      { price: 0.1, perKit: 3, engraving: 0.005 },
    ],
    server: { products: 0.9, engraving: 0.03, total: 0.93 },
  },
];

function toKit({ kits, box, items }: Case) {
  const kitBox = box ? ({ id: 'box', name: 'Caixa', sku: 'CX', price: box.price } as KitBox) : null;
  const kitItems = items.map(
    (line, i) =>
      ({
        id: `i${i}`,
        name: `i${i}`,
        sku: `i${i}`,
        price: line.price,
        quantity: line.perKit,
      }) as KitItem,
  );
  const priced = (total: number, quantity: number) => ({
    enabled: true,
    totalPrice: total,
    pricedQuantity: quantity,
  });
  const personalization: KitPersonalization = {
    box: box?.engraving ? priced(box.engraving, kits) : { enabled: false },
    items: Object.fromEntries(
      items.flatMap((line, i) =>
        line.engraving ? [[`i${i}`, priced(line.engraving, line.perKit * kits)]] : [],
      ),
    ),
  };
  return { kitBox, kitItems, personalization };
}

describe('preço do kit: tela x fn_kit_quote_assert_server_price', () => {
  it.each(CASES)('$name', (testCase) => {
    const { kitBox, kitItems, personalization } = toKit(testCase);
    const pricing = calculateTotalKitPrice(kitBox, kitItems, personalization, testCase.kits);

    expect({
      products: pricing.productsPrice,
      engraving: pricing.personalizationPrice,
      total: pricing.total,
    }).toEqual(testCase.server);
  });
});
