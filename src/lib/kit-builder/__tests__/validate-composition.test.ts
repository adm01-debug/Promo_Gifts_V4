/**
 * P0 #49 (auditoria 2026-11-28, item 146): as pendências impeditivas do kit
 * saem tipadas (code/category/target) para o checklist agrupar por categoria
 * e levar ao passo de correção sem casar texto. `getKitValidationErrors`
 * continua devolvendo as mesmas strings para os consumidores atuais.
 */
import { describe, expect, it } from 'vitest';

import {
  getKitValidationErrors,
  getKitValidationIssues,
} from '@/lib/kit-builder/validate-composition';
import type { KitBox, KitItem, KitPersonalization } from '@/lib/kit-builder';

const box: KitBox = {
  id: 'box',
  name: 'Caixa',
  sku: 'BOX',
  imageUrl: null,
  price: 10,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8000,
};

function item(overrides: Partial<KitItem> = {}): KitItem {
  return {
    id: 'item',
    name: 'Caneta',
    sku: 'SKU',
    imageUrl: null,
    price: 5,
    quantity: 1,
    width: 2,
    height: 2,
    depth: 2,
    volume: 8,
    ...overrides,
  };
}

const noPersonalization: KitPersonalization = { box: { enabled: false }, items: {} };

function input(overrides: Partial<Parameters<typeof getKitValidationIssues>[0]> = {}) {
  return {
    box,
    items: [item()],
    personalization: noPersonalization,
    kitQuantity: 1,
    volumeUsagePercent: 1,
    itemsWeight: 0,
    ...overrides,
  };
}

const codes = (overrides: Parameters<typeof input>[0] = {}) =>
  getKitValidationIssues(input(overrides)).map((issue) => issue.code);

describe('getKitValidationIssues', () => {
  it('kit completo não tem pendência', () => {
    expect(getKitValidationIssues(input())).toEqual([]);
  });

  describe('nome do kit', () => {
    it('kit sem nome não passa na revisão', () => {
      expect(codes({ name: '' })).toContain('kit_name_missing');
      expect(codes({ name: '   ' })).toContain('kit_name_missing');
    });

    it('nome preenchido não gera pendência', () => {
      expect(codes({ name: 'Kit Boas-Vindas' })).not.toContain('kit_name_missing');
    });

    it('chamadas que não informam nome (retrocompat) não são bloqueadas', () => {
      expect(codes()).not.toContain('kit_name_missing');
    });
  });

  describe('cadastral', () => {
    it('caixa e itens ausentes apontam para o passo de cada um', () => {
      const issues = getKitValidationIssues(input({ box: null, items: [] }));
      expect(issues.filter((issue) => issue.category === 'cadastral')).toEqual([
        expect.objectContaining({ code: 'box_missing', target: 'box' }),
        expect.objectContaining({ code: 'items_missing', target: 'items' }),
      ]);
    });

    it('dimensões não confirmadas da caixa e do item, com a linha do item', () => {
      const issues = getKitValidationIssues(
        input({
          box: { ...box, dimensionsKnown: false },
          items: [item({ lineId: 'item:base', dimensionsKnown: false })],
        }),
      );
      expect(issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'box_dimensions_unknown',
            category: 'cadastral',
            target: 'box',
          }),
          expect.objectContaining({
            code: 'item_dimensions_unknown',
            category: 'cadastral',
            target: 'items',
            lineId: 'item:base',
          }),
        ]),
      );
    });
  });

  describe('física', () => {
    it('volume, encaixe e peso excedidos são físicos e levam aos itens', () => {
      const big = item({ name: 'Peso de papel', width: 50, height: 50, depth: 50, volume: 125000 });
      const issues = getKitValidationIssues(
        input({
          box: { ...box, maxWeight: 1000 },
          items: [big],
          volumeUsagePercent: 150,
          itemsWeight: 2000,
        }),
      );
      const fisicas = issues.filter((issue) => issue.category === 'fisica');
      expect(fisicas.map((issue) => issue.code)).toEqual([
        'volume_exceeded',
        'item_incompatible',
        'weight_exceeded',
      ]);
      expect(fisicas.every((issue) => issue.target === 'items')).toBe(true);
      expect(fisicas[1].lineId).toBe('item:base');
    });

    it('item cujo nome contém "peso" não vira pendência de peso', () => {
      const issues = getKitValidationIssues(
        input({ items: [item({ name: 'Peso de papel', width: 50, height: 50, depth: 50 })] }),
      );
      expect(issues.map((issue) => issue.code)).toEqual(['item_incompatible']);
    });

    it('sem limite de peso cadastrado não acusa peso', () => {
      expect(codes({ itemsWeight: 99999 })).not.toContain('weight_exceeded');
    });
  });

  describe('financeira', () => {
    it('preço desconhecido do item é financeiro', () => {
      expect(getKitValidationIssues(input({ items: [item({ priceKnown: false })] }))).toEqual([
        expect.objectContaining({ code: 'price_unknown', category: 'financeira', target: 'items' }),
      ]);
    });

    it('caixa sem preço leva ao passo da caixa', () => {
      expect(getKitValidationIssues(input({ box: { ...box, priceKnown: false } }))).toEqual([
        expect.objectContaining({ code: 'price_unknown', category: 'financeira', target: 'box' }),
      ]);
    });

    it('personalização sem preço é financeira e leva à personalização', () => {
      const issues = getKitValidationIssues(
        input({
          personalization: {
            box: { enabled: true, techniqueId: 't', positionCode: 'p' },
            items: {},
          },
        }),
      );
      expect(issues).toEqual([
        expect.objectContaining({
          code: 'personalization_price_pending',
          category: 'financeira',
          target: 'personalization',
        }),
      ]);
    });

    it('personalização com preço para a quantidade atual não acusa pendência', () => {
      expect(
        codes({
          personalization: {
            box: {
              enabled: true,
              techniqueId: 't',
              positionCode: 'p',
              estimatedPrice: 2,
              totalPrice: 2,
              pricedQuantity: 1,
            },
            items: {},
          },
        }),
      ).toEqual([]);
    });
  });

  describe('personalização', () => {
    it('técnica/área faltando é pendência de personalização', () => {
      const issues = getKitValidationIssues(
        input({ personalization: { box: { enabled: true }, items: {} } }),
      );
      expect(issues[0]).toEqual(
        expect.objectContaining({
          code: 'personalization_incomplete',
          category: 'personalizacao',
          target: 'personalization',
        }),
      );
    });

    it('personalização desligada não gera pendência', () => {
      expect(codes({ personalization: { box: { enabled: false }, items: {} } })).toEqual([]);
    });

    it('medida acima do máximo da técnica é pendência que bloqueia a revisão', () => {
      const personalization: KitPersonalization = {
        box: {
          enabled: true,
          techniqueId: 'tech',
          positionCode: 'area',
          estimatedPrice: 5,
          pricedQuantity: 1,
          totalPrice: 5,
          dimensionIssue: 'A largura digitada (20 cm) passa do máximo de 8 cm desta técnica/área.',
        },
        items: {},
      };
      const issues = getKitValidationIssues(input({ personalization }));
      expect(issues).toHaveLength(1);
      expect(issues[0]).toEqual(
        expect.objectContaining({
          code: 'personalization_dimension_exceeded',
          category: 'personalizacao',
          target: 'personalization',
        }),
      );
      expect(issues[0].message).toContain('máximo de 8 cm');
    });

    it('medida só bloqueia enquanto a personalização está ligada', () => {
      const personalization: KitPersonalization = {
        box: { enabled: false, dimensionIssue: 'A largura digitada passa do máximo.' },
        items: {},
      };
      expect(codes({ personalization })).toEqual([]);
    });
  });
});

describe('getKitValidationErrors (adaptador string[])', () => {
  it('devolve exatamente as mensagens das pendências tipadas, na mesma ordem', () => {
    const scenario = input({
      box: null,
      items: [],
      personalization: { box: { enabled: true }, items: {} },
    });
    expect(getKitValidationErrors(scenario)).toEqual(
      getKitValidationIssues(scenario).map((issue) => issue.message),
    );
    expect(getKitValidationErrors(scenario)).toEqual([
      'Selecione uma caixa',
      'Adicione pelo menos um item ao kit',
      'Conclua técnica e área de aplicação da personalização antes de revisar',
      'Aguarde o preço da personalização antes de revisar ou criar o orçamento',
    ]);
  });

  describe('E575 - sublimação só em peça branca', () => {
    const personalizacaoSublimacao = (): KitPersonalization => ({
      box: { enabled: false },
      items: {
        'item:base': {
          enabled: true,
          techniqueId: 't-sub',
          techniqueName: 'Sublimação',
          techniqueCode: 'SUBL-01',
          positionCode: 'FRENTE',
          colors: 1,
          estimatedPrice: 2,
          pricedQuantity: 1,
          totalPrice: 2,
        },
      },
    });
    const comCor = (colorName?: string) =>
      input({
        items: [item({ selectedColor: colorName ? { name: colorName } : undefined })],
        personalization: personalizacaoSublimacao(),
      });

    it('acusa item colorido com sublimação', () => {
      const issues = getKitValidationIssues(comCor('Azul'));
      expect(issues).toContainEqual(
        expect.objectContaining({
          code: 'personalization_sublimacao_peca_branca',
          category: 'personalizacao',
          target: 'personalization',
          lineId: 'item:base',
        }),
      );
      expect(issues.find((i) => i.code === 'personalization_sublimacao_peca_branca')?.message).toContain(
        'Sublimação só pode ser vendida em peça branca. Escolha a variante branca ou outra gravação.',
      );
    });

    it('aceita peça branca com sublimação', () => {
      expect(codes(comCor('Branco'))).not.toContain('personalization_sublimacao_peca_branca');
    });

    it('recusa quando o item não informa cor', () => {
      expect(codes(comCor(undefined))).toContain('personalization_sublimacao_peca_branca');
    });

    it('sublimação desligada não gera pendência', () => {
      const personalization: KitPersonalization = {
        box: { enabled: false },
        items: { 'item:base': { enabled: false, techniqueId: 't-sub', techniqueName: 'Sublimação' } },
      };
      expect(
        codes({ items: [item({ selectedColor: { name: 'Azul' } })], personalization }),
      ).not.toContain('personalization_sublimacao_peca_branca');
    });

    it('técnica que não é sublimação em peça colorida continua válida', () => {
      const personalization: KitPersonalization = {
        box: { enabled: false },
        items: {
          'item:base': {
            enabled: true,
            techniqueId: 't-laser',
            techniqueName: 'Laser',
            positionCode: 'FRENTE',
            colors: 1,
            estimatedPrice: 2,
            pricedQuantity: 1,
            totalPrice: 2,
          },
        },
      };
      expect(
        codes({ items: [item({ selectedColor: { name: 'Azul' } })], personalization }),
      ).not.toContain('personalization_sublimacao_peca_branca');
    });
  });
});
