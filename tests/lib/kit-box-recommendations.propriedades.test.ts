/**
 * Limites físicos da recomendação de caixa e do preço do kit, por propriedades:
 * rotação não muda o veredito, mais coisa nunca "passa a caber", mais peso nunca
 * melhora a posição de uma caixa e mais kits nunca barateia o total.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  evaluateBoxForItems,
  rankBoxesForItems,
  type KitBox,
  type KitItem,
} from '@/lib/kit-builder';
import { calculateTotalKitPrice } from '@/lib/kit-builder/price-calculator';

type Medidas = [number, number, number];

const medida = fc.integer({ min: 1, max: 30 });
const medidas = fc.tuple(medida, medida, medida);
const PERMUTACOES: Medidas[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
const permutacao = fc.constantFrom(...PERMUTACOES);
const girar = (m: Medidas, [a, b, c]: Medidas): Medidas => [m[a]!, m[b]!, m[c]!];

const caixa = ([w, h, d]: Medidas, extra: Partial<KitBox> = {}): KitBox => ({
  id: 'caixa',
  name: 'Caixa',
  sku: 'caixa',
  imageUrl: null,
  price: 10,
  internalWidth: w,
  internalHeight: h,
  internalDepth: d,
  internalVolume: w * h * d,
  dimensionsKnown: true,
  ...extra,
});

const item = (
  [width, height, depth]: Medidas,
  quantity = 1,
  extra: Partial<KitItem> = {},
): KitItem => ({
  id: 'item',
  name: 'Item',
  sku: 'item',
  imageUrl: null,
  price: 7.99,
  width,
  height,
  depth,
  volume: width * height * depth,
  dimensionsKnown: true,
  quantity,
  ...extra,
});

describe('recomendação de caixa — limites físicos', () => {
  it('girar o item ou a caixa não muda se cabe', () => {
    fc.assert(
      fc.property(medidas, medidas, permutacao, permutacao, (c, i, giroCaixa, giroItem) => {
        const reto = evaluateBoxForItems(caixa(c), [item(i)]);
        const girado = evaluateBoxForItems(caixa(girar(c, giroCaixa)), [item(girar(i, giroItem))]);
        expect(girado.compatibility.fits).toBe(reto.compatibility.fits);
        expect(girado.status).toBe(reto.status);
      }),
      { numRuns: 300 },
    );
  });

  it('um lado do item maior que o maior lado da caixa nunca cabe', () => {
    fc.assert(
      fc.property(medidas, permutacao, (c, giro) => {
        const comprido: Medidas = [Math.max(...c) + 1, 1, 1];
        const r = evaluateBoxForItems(caixa(c), [item(girar(comprido, giro))]);
        expect(r.status).toBe('incompatible');
      }),
    );
  });

  it('acrescentar unidades nunca faz passar a caber; aumentar a caixa nunca faz deixar de caber', () => {
    fc.assert(
      fc.property(medidas, medidas, fc.integer({ min: 1, max: 8 }), (c, i, q) => {
        const antes = evaluateBoxForItems(caixa(c), [item(i, q)]).compatibility.fits;
        const comMais = evaluateBoxForItems(caixa(c), [item(i, q + 1)]).compatibility.fits;
        if (!antes) expect(comMais).toBe(false);
        const maior: Medidas = [c[0] + 1, c[1] + 1, c[2] + 1];
        if (antes)
          expect(evaluateBoxForItems(caixa(maior), [item(i, q)]).compatibility.fits).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('o limite de volume utilizável é 75% da caixa, inclusive no limite', () => {
    const cheia = caixa([10, 10, 4]);
    expect(evaluateBoxForItems(cheia, [item([10, 10, 3])]).compatibility.fits).toBe(true);
    expect(evaluateBoxForItems(cheia, [item([10, 10, 3.01])]).compatibility.fits).toBe(false);
  });

  it('mais peso nunca faz a caixa que aguenta passar para trás da que não aguenta', () => {
    const forte = caixa([30, 30, 30], { id: 'forte', name: 'Forte', maxWeight: 10_000 });
    const fraca = caixa([30, 30, 30], { id: 'fraca', name: 'Fraca', maxWeight: 500 });
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 9_000 }), (peso) => {
        const ordem = rankBoxesForItems([fraca, forte], [item([5, 5, 5], 1, { weight: peso })]).map(
          (r) => r.box.id,
        );
        if (peso > 500) expect(ordem[0]).toBe('forte');
      }),
    );
  });

  it('o peso da composição só aparece quando todos os itens informam peso', () => {
    const c = caixa([30, 30, 30]);
    const comPeso = item([5, 5, 5], 3, { weight: 200 });
    expect(evaluateBoxForItems(c, [comPeso]).compositionWeight).toBe(600);
    expect(
      evaluateBoxForItems(c, [comPeso, item([2, 2, 2], 1, { id: 'sem' })]).compositionWeight,
    ).toBeUndefined();
  });
});

describe('preço do kit — propriedades', () => {
  const semGravacao = { box: { enabled: false }, items: {} };
  const centavos = fc.integer({ min: 0, max: 100_000 }).map((c) => c / 100);

  it('total = caixa + itens ao centavo, e mais kits nunca barateia', () => {
    fc.assert(
      fc.property(
        centavos,
        centavos,
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1, max: 2_000 }),
        (precoCaixa, precoItem, qtd, kits) => {
          const c = caixa([10, 10, 10], { price: precoCaixa });
          const itens = [item([1, 1, 1], qtd, { price: precoItem })];
          const r = calculateTotalKitPrice(c, itens, semGravacao, kits);
          const esperado =
            Math.round(precoCaixa * 100) * kits + Math.round(precoItem * 100) * qtd * kits;
          expect(Math.round(r.total * 100)).toBe(esperado);
          const maisUm = calculateTotalKitPrice(c, itens, semGravacao, kits + 1);
          expect(maisUm.total).toBeGreaterThanOrEqual(r.total);
        },
      ),
      { numRuns: 300 },
    );
  });
});
