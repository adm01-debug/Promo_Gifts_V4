import { describe, expect, it } from 'vitest';
import { emptyForm, formInput, formProblem, parseAmount, quoteRequestOf } from '../form';

const filled = {
  ...emptyForm('Caixa de teste'),
  quantity: '10',
  supplierName: ' Fornecedor X ',
  cost: '7,50',
};

describe('quadro do item fora do catálogo', () => {
  it.each([
    ['12,50', 12.5],
    ['12.50', 12.5],
    ['1.234,56', 1234.56],
    ['1.500', 1500],
    ['0.125', 0.125],
    ['R$ 8', 8],
  ])('lê o valor %s', (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });

  it.each(['', '0', '-3', 'abc', '1e5', 'NaN', '1,2,3'])('recusa %s', (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  it('confere o que falta', () => {
    expect(formProblem(emptyForm('ab'), false)).toContain('nome do item');
    expect(formProblem({ ...filled, quantity: '0' }, false)).toContain('quantidade');
    expect(formProblem({ ...filled, cost: '' }, true)).toContain('valor do fornecedor');
    expect(formProblem({ ...filled, supplierName: '' }, true)).toContain('fornecedor');
    expect(formProblem({ ...filled, unit: 'lote' }, true)).toContain('peças vêm no lote');
    expect(formProblem(filled, true)).toBeNull();
    expect(formProblem({ ...filled, cost: '', supplierName: '' }, false)).toBeNull();
  });

  it('sem liberação o valor digitado não entra no pedido', () => {
    const base = { organizationId: 'org', photoPath: null };
    expect(formInput(filled, { ...base, withCost: false }).cost).toBeNull();
    expect(formInput(filled, { ...base, withCost: true })).toMatchObject({
      name: 'Caixa de teste',
      quantity: 10,
      supplierName: 'Fornecedor X',
      cost: { cost: 7.5, unit: 'peca', piecesPerUnit: null },
    });
  });

  it('o pedido de cotação nunca leva o valor', () => {
    expect(JSON.stringify(quoteRequestOf(filled, 'u/a.pdf'))).not.toContain('7');
  });
});
