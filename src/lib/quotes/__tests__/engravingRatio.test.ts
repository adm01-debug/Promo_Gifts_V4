import { describe, it, expect } from 'vitest';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { isEngravingAboveLimit } from '../engravingRatio';

const item = (preco: number, gravacoes: number[], over: Partial<QuoteItem> = {}): QuoteItem =>
  ({
    product_name: 'Caneca',
    quantity: 1,
    unit_price: preco,
    personalizations: gravacoes.map((valor) => ({ total_cost: valor })),
    ...over,
  }) as QuoteItem;

describe('isEngravingAboveLimit (E745)', () => {
  it.each([
    ['abaixo', item(1000, [300]), false],
    ['acima', item(1000, [600]), true],
    ['exatamente 50%', item(1000, [500]), false],
    ['um centavo acima', item(1000, [500.01]), true],
    ['desconto de 20%: base 800', item(1000, [450], { discount_percentage: 20 }), true],
    ['desconto em reais: base 800', item(1000, [450], { discount_amount: 200 }), true],
    ['base é quantidade × preço', item(10, [600], { quantity: 100 }), true],
    ['sem gravação', item(1000, []), false],
    ['item de valor zero', item(0, [100]), true],
    ['duas gravações somadas', item(1000, [300, 250]), true],
    ['soma de centavos igual a 50%', item(0.6, [0.1, 0.2]), false],
    ['preço ausente', item(undefined as unknown as number, [600]), false],
    ['preço inválido', item(Number.NaN, [600]), false],
    ['gravação ausente', item(1000, [undefined as unknown as number]), false],
    ['gravação inválida', item(1000, [Number.POSITIVE_INFINITY]), false],
  ])('%s', (_nome, linha, esperado) => {
    expect(isEngravingAboveLimit(linha)).toBe(esperado);
  });
});
