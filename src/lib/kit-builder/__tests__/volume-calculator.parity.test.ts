import { describe, expect, it } from 'vitest';
import {
  PACKING_EFFICIENCY,
  calculateUsableVolume,
  calculateVolumeUsagePercent,
  checkItemFits,
} from '../volume-calculator';
import type { KitBox, KitItem } from '../types';

// Os mesmos cenários de `tests/sql/kit-fit-parity/assert.sql`: a regra de encaixe
// precisa valer igual no editor (aqui), no orçamento do front e no servidor.
function box(cm: number): KitBox {
  return {
    id: 'box', name: 'Caixa', sku: 'BOX', imageUrl: null, price: 0,
    internalWidth: cm, internalHeight: cm, internalDepth: cm,
    internalVolume: cm * cm * cm,
  } as KitBox;
}

function item(width: number, height: number, depth: number): KitItem {
  return {
    id: 'item', name: 'Item', sku: 'SKU', imageUrl: null, price: 0,
    width, height, depth, volume: width * height * depth, quantity: 1,
  } as KitItem;
}

describe('regra canônica de encaixe (paridade com fn_check_item_fits)', () => {
  const caixa20 = box(20);

  it('capacidade útil é o volume interno vezes 0,75', () => {
    expect(PACKING_EFFICIENCY).toBe(0.75);
    expect(calculateUsableVolume(caixa20)).toBe(6000);
  });

  it('percentual de uso é calculado sobre a capacidade útil', () => {
    expect(calculateVolumeUsagePercent(6000, 8000)).toBe(100);
  });

  it('aceita item que cabe em volume e em dimensão', () => {
    expect(checkItemFits(item(10, 10, 10), caixa20, []).fits).toBe(true);
    expect(checkItemFits(item(18, 18, 18), caixa20, []).fits).toBe(true);
  });

  it('recusa item que cabe em volume mas não em nenhuma orientação', () => {
    const result = checkItemFits(item(30, 2, 2), caixa20, []);
    expect(result.fits).toBe(false);
    expect(result.reason).toContain('orienta');
  });

  it('recusa item que passa da capacidade útil mesmo cabendo nas dimensões', () => {
    expect(checkItemFits(item(20, 20, 20), caixa20, []).fits).toBe(false);
  });

  it('recusa quando o volume acumulado estoura a capacidade útil', () => {
    expect(checkItemFits(item(10, 10, 10), caixa20, [item(17, 18, 18)]).fits).toBe(false);
  });

  it('sem dimensões confirmadas não bloqueia e assume confiança desconhecida', () => {
    const semDims = { ...item(1, 1, 1), dimensionsKnown: false } as KitItem;
    const result = checkItemFits(semDims, caixa20, []);
    expect(result.fits).toBe(true);
    expect(result.confidence).toBe('unknown');
  });
});
