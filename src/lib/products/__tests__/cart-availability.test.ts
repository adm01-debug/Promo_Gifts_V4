/**
 * Carrinho → orçamento: produto desativado não pode entrar no orçamento.
 */
import { describe, expect, it } from 'vitest';
import {
  buildCartUnavailableMessage,
  splitCartItemsByAvailability,
} from '@/lib/products/cart-availability';

const items = [
  { productId: 'p1', productName: 'Caneta reciclável' },
  { productId: 'p2', productName: 'Caderneta kraft' },
  { productId: 'p3', productName: 'Squeeze inox' },
];

describe('disponibilidade dos itens do carrinho', () => {
  it('separa os itens desativados dos válidos', () => {
    const split = splitCartItemsByAvailability(items, new Set(['p2']));
    expect(split.available.map((i) => i.productId)).toEqual(['p1', 'p3']);
    expect(split.unavailable.map((i) => i.productId)).toEqual(['p2']);
  });

  it('sem nenhum inativo, o carrinho passa inteiro', () => {
    const split = splitCartItemsByAvailability(items, new Set());
    expect(split.available).toHaveLength(3);
    expect(split.unavailable).toHaveLength(0);
    expect(buildCartUnavailableMessage(split.unavailable, 3)).toBeNull();
  });

  it('avisa quando o carrinho inteiro está fora de linha', () => {
    const split = splitCartItemsByAvailability(items, new Set(['p1', 'p2', 'p3']));
    const message = buildCartUnavailableMessage(split.unavailable, split.available.length);
    expect(message?.description).toMatch(/carrinho ficou sem itens válidos/);
  });

  it('resume os nomes quando há muitos itens fora de linha', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ productId: id, productName: `Produto ${id}` }));
    const message = buildCartUnavailableMessage(many, 1);
    expect(message?.description).toMatch(/Produto a, Produto b, Produto c e mais 2/);
    expect(message?.description).toMatch(/saíram deste orçamento/);
  });
});
