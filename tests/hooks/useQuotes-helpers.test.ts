/**
 * O que vai para a tabela `quotes` ao salvar: frete em coluna própria, um só tipo
 * de desconto, markup dentro da faixa e contato sempre presente no patch.
 */
import { describe, expect, it } from 'vitest';
import { buildInsertPayload, buildUpdatePayload } from '@/hooks/quotes/quoteHelpers';

const totals = { subtotal: 1000, discountAmount: 100, total: 900 };

describe('payload do orçamento — frete', () => {
  it('grava tipo e valor nas colunas, sem mexer na nota interna', () => {
    const quote = { shipping_type: 'fob_pre', shipping_cost: 150.506, internal_notes: 'Nota' };
    for (const payload of [
      buildInsertPayload(quote, 'u1', 'org1', totals),
      buildUpdatePayload(quote, totals),
    ]) {
      expect(payload).toMatchObject({
        shipping_type: 'fob_pre',
        shipping_cost: 150.51,
        internal_notes: 'Nota',
      });
    }
  });
});

describe('payload do orçamento — desconto', () => {
  it('em percentual, não grava também o valor calculado', () => {
    const payload = buildUpdatePayload({ discount_percent: 10 }, totals);
    expect(payload).toMatchObject({ discount_percent: 10, discount_amount: 0, total: 900 });
  });

  it('em valor, zera o percentual', () => {
    const payload = buildUpdatePayload({ discount_amount: 100 }, totals);
    expect(payload).toMatchObject({ discount_percent: 0, discount_amount: 100 });
  });

  it('recusa desconto maior que o subtotal, ao criar e ao atualizar', () => {
    const over = { subtotal: 100, discountAmount: 150, total: -50 };
    expect(() => buildInsertPayload({}, 'u1', 'org1', over)).toThrow(/não pode exceder/);
    expect(() => buildUpdatePayload({}, over)).toThrow(/não pode exceder/);
  });
});

describe('payload do orçamento — markup e contato', () => {
  it.each([
    [-5, 0],
    [12.5, 12.5],
    [80, 50],
  ])('markup %s é gravado como %s', (informed, stored) => {
    const payload = buildUpdatePayload({ negotiation_markup_percent: informed }, totals);
    expect(payload.negotiation_markup_percent).toBe(stored);
  });

  it('contato removido vai como null no patch, para o banco limpar o campo', () => {
    const payload = buildUpdatePayload({}, totals);
    expect(payload).toHaveProperty('contact_id', null);
  });
});
