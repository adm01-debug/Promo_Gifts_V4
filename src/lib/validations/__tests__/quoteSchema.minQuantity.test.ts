import { describe, it, expect } from 'vitest';
import { findItemsBelowMinQuantity, formatMinQuantityViolations } from '../quoteSchema';

describe('findItemsBelowMinQuantity (MOQ do fornecedor)', () => {
  it('acusa item abaixo do mínimo e mantém o que está no mínimo ou acima', () => {
    const violations = findItemsBelowMinQuantity([
      { product_name: 'Caneca Porcelana', quantity: 10, min_quantity: 50 },
      { product_name: 'Squeeze Inox', quantity: 50, min_quantity: 50 },
      { product_name: 'Copo Térmico', quantity: 200, min_quantity: 50 },
    ]);

    expect(violations).toEqual([
      { productName: 'Caneca Porcelana', quantity: 10, minQuantity: 50 },
    ]);
  });

  it('ignora itens sem mínimo ou com mínimo <= 1', () => {
    const violations = findItemsBelowMinQuantity([
      { product_name: 'Sem MOQ', quantity: 1 },
      { product_name: 'MOQ nulo', quantity: 1, min_quantity: null },
      { product_name: 'MOQ 1', quantity: 1, min_quantity: 1 },
      { product_name: 'MOQ inválido', quantity: 1, min_quantity: Number.NaN },
    ]);

    expect(violations).toEqual([]);
  });

  it('usa "Item sem nome" quando o produto não traz nome', () => {
    const violations = findItemsBelowMinQuantity([
      { product_name: '   ', quantity: 2, min_quantity: 5 },
    ]);

    expect(violations).toHaveLength(1);
    expect(violations[0].productName).toBe('Item sem nome');
  });

  it('monta a mensagem citando produto, mínimo e quantidade do orçamento', () => {
    const message = formatMinQuantityViolations([
      { productName: 'Caneca Porcelana', quantity: 10, minQuantity: 50 },
      { productName: 'Squeeze Inox', quantity: 5, minQuantity: 25 },
    ]);

    expect(message).toContain('"Caneca Porcelana" pede no mínimo 50 (no orçamento: 10)');
    expect(message).toContain('"Squeeze Inox" pede no mínimo 25 (no orçamento: 5)');
    expect(message).toContain('; ');
  });
});
