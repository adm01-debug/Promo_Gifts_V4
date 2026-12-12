import { describe, it, expect } from 'vitest';
import type { KitBox, KitItem } from '@/lib/kit-builder/types';
import { mergeAICompositionIntoKit } from '@/lib/kit-builder/merge-ai-composition';

function item(overrides: Partial<KitItem> & Pick<KitItem, 'id'>): KitItem {
  return {
    name: 'Produto',
    sku: 'SKU',
    imageUrl: null,
    price: 10,
    width: 10,
    height: 10,
    depth: 10,
    volume: 1000,
    quantity: 1,
    ...overrides,
  } as KitItem;
}

const box = { id: 'box-1' } as KitBox;
const alwaysFits = () => ({ fits: true, reason: '' });

describe('mergeAICompositionIntoKit', () => {
  it('preserva o que já estava no kit e acrescenta o sugerido', () => {
    const current = [item({ id: 'meu', quantity: 4 })];
    const suggested = [item({ id: 'sug-1' }), item({ id: 'sug-2' })];

    const result = mergeAICompositionIntoKit(current, suggested, box, alwaysFits);

    expect(result.items.map((i) => i.id)).toEqual(['meu', 'sug-1', 'sug-2']);
    expect(result.items[0].quantity).toBe(4);
    expect(result.applied).toHaveLength(2);
    expect(result.skipped).toHaveLength(0);
  });

  it('incrementa a quantidade quando a sugestão repete um item já presente', () => {
    const current = [item({ id: 'igual', quantity: 2 })];

    const result = mergeAICompositionIntoKit(current, [item({ id: 'igual' })], box, alwaysFits);

    expect(result.items).toHaveLength(1);
    expect(result.items[0].quantity).toBe(3);
  });

  it('descarta apenas o que não cabe e registra o motivo', () => {
    const current = [item({ id: 'meu' })];
    const suggested = [item({ id: 'cabe' }), item({ id: 'nao-cabe' })];

    const fits = (candidate: KitItem) =>
      candidate.id === 'nao-cabe'
        ? { fits: false, reason: 'Volume excedido' }
        : { fits: true, reason: '' };

    const result = mergeAICompositionIntoKit(current, suggested, box, fits);

    expect(result.items.map((i) => i.id)).toEqual(['meu', 'cabe']);
    expect(result.skipped).toEqual([
      { item: expect.objectContaining({ id: 'nao-cabe' }), reason: 'Volume excedido' },
    ]);
  });

  it('sem caixa escolhida aceita tudo, porque não há limite de volume ainda', () => {
    const result = mergeAICompositionIntoKit([], [item({ id: 'a' }), item({ id: 'b' })], null, () => ({
      fits: false,
      reason: 'não deveria ser chamado',
    }));

    expect(result.items).toHaveLength(2);
    expect(result.skipped).toHaveLength(0);
  });

  it('não altera a lista original recebida', () => {
    const current = [item({ id: 'meu' })];
    const snapshot = [...current];

    mergeAICompositionIntoKit(current, [item({ id: 'novo' })], box, alwaysFits);

    expect(current).toEqual(snapshot);
  });
});