import { describe, expect, it } from 'vitest';
import { getStockInfo, LOW_STOCK_THRESHOLD } from '../StockAlert';

/**
 * O estoque exibido no simulador vem de `products.stock_quantity`. Quando a
 * fonte não informa, o status tem de ser 'unknown' — StockAlert/StockBadge não
 * renderizam nada nesse caso, e é isso que impede o vendedor de ver um número
 * de disponibilidade que ninguém mediu.
 */
describe('getStockInfo', () => {
  it('sem produto, status desconhecido', () => {
    expect(getStockInfo(undefined)).toEqual({ available: 0, status: 'unknown' });
    expect(getStockInfo(null)).toEqual({ available: 0, status: 'unknown' });
  });

  it('produto sem estoque informado não vira alerta', () => {
    expect(getStockInfo({}).status).toBe('unknown');
    expect(getStockInfo({ stock: null }).status).toBe('unknown');
    expect(getStockInfo({ stock: Number.NaN }).status).toBe('unknown');
  });

  it('zero ou negativo é estoque esgotado', () => {
    expect(getStockInfo({ stock: 0 })).toEqual({ available: 0, status: 'out_of_stock' });
    expect(getStockInfo({ stock: -5 })).toEqual({ available: 0, status: 'out_of_stock' });
  });

  it('abaixo do limite é estoque baixo; no limite já é normal', () => {
    expect(getStockInfo({ stock: LOW_STOCK_THRESHOLD - 1 }).status).toBe('low_stock');
    expect(getStockInfo({ stock: LOW_STOCK_THRESHOLD })).toEqual({
      available: LOW_STOCK_THRESHOLD,
      status: 'in_stock',
    });
  });

  it('fração do banco é truncada, não arredondada para cima', () => {
    expect(getStockInfo({ stock: 120.9 })).toEqual({ available: 120, status: 'in_stock' });
  });
});
