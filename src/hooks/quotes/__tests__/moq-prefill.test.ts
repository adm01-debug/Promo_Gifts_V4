/**
 * MOQ por item — os prefills precisam carregar o min_quantity do produto
 * para que o step "Itens" do builder consiga bloquear quantidade abaixo do
 * mínimo de venda do fornecedor.
 */
import { describe, it, expect } from 'vitest';
import {
  mapCartItemsToQuoteItems,
  mapCollectionProductsToQuoteItems,
  parseUrlItemsParam,
  buildSimulatorQuoteItem,
} from '../useQuoteBuilderState.helpers';

describe('MOQ — min_quantity nos prefills', () => {
  it('carrinho propaga min_quantity', () => {
    const [item] = mapCartItemsToQuoteItems([
      { product_id: 'p1', product_name: 'Caneca', quantity: 10, unit_price: 5, min_quantity: 50 },
    ]);
    expect(item.min_quantity).toBe(50);
  });

  it('colecao propaga min_quantity e aceita null', () => {
    const items = mapCollectionProductsToQuoteItems([
      { product_id: 'p1', product_name: 'A', unit_price: 1, quantity: 1, min_quantity: 24 },
      { product_id: 'p2', product_name: 'B', unit_price: 1, quantity: 1, min_quantity: null },
    ]);
    expect(items[0].min_quantity).toBe(24);
    expect(items[1].min_quantity).toBeUndefined();
  });

  it('URL params propagam min_quantity', () => {
    const [item] = parseUrlItemsParam([
      JSON.stringify({ product_id: 'p1', product_name: 'A', quantity: 2, min_quantity: 100 }),
    ]);
    expect(item.min_quantity).toBe(100);
  });

  it('simulador propaga minQuantity do produto', () => {
    const built = buildSimulatorQuoteItem({
      product: { id: 'p1', name: 'A', price: 9, minQuantity: 12 },
      quantity: 3,
    });
    expect(built?.item.min_quantity).toBe(12);
  });
});
