/**
 * freight-quest: validação do orçamento com frete, sobre o schema real
 * (`src/lib/validations/quoteSchema.ts`) que o builder usa antes de salvar e enviar.
 */
import { describe, expect, it } from 'vitest';
import {
  QUOTE_FIELD_LABELS,
  quoteFormSchema,
  validateQuoteForm,
} from '@/lib/validations/quoteSchema';

const BASE = {
  clientId: 'client-001',
  contactId: 'contact-001',
  paymentMethod: 'boleto',
  paymentTerms: '30_dias',
  deliveryTime: '21_dias',
  shippingType: 'cif',
  shippingCost: 0,
};

const issuePaths = (input: Record<string, unknown>) => {
  const result = quoteFormSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('quoteFormSchema — frete', () => {
  it.each([
    ['cif', 0, true],
    ['fob', 0, true],
    ['fob_pre', 0.01, true],
    ['cif', 100, false],
    ['fob', 50, false],
    ['fob_pre', 0, false],
    ['fob_pre', -10, false],
  ])('%s com custo %s → válido: %s', (shippingType, shippingCost, valid) => {
    expect(issuePaths({ ...BASE, shippingType, shippingCost })).toEqual(
      valid ? [] : ['shippingCost'],
    );
  });

  it('custo como texto ou nulo é recusado', () => {
    expect(issuePaths({ ...BASE, shippingCost: '0' })).toContain('shippingCost');
    expect(issuePaths({ ...BASE, shippingCost: null })).toContain('shippingCost');
  });
});

describe('quoteFormSchema — desconto e observações', () => {
  it('percentual vai até 100; em valor não tem teto aqui', () => {
    expect(issuePaths({ ...BASE, discountType: 'percent', discountValue: 100 })).toEqual([]);
    expect(issuePaths({ ...BASE, discountType: 'percent', discountValue: 100.01 })).toEqual([
      'discountValue',
    ]);
    expect(issuePaths({ ...BASE, discountType: 'amount', discountValue: 5000 })).toEqual([]);
  });

  it('desconto negativo é recusado', () => {
    expect(issuePaths({ ...BASE, discountValue: -1 })).toContain('discountValue');
  });

  it('observações vão até 2000 caracteres', () => {
    expect(issuePaths({ ...BASE, notes: 'a'.repeat(2000) })).toEqual([]);
    expect(issuePaths({ ...BASE, notes: 'a'.repeat(2001) })).toEqual(['notes']);
  });
});

describe('validateQuoteForm — o que o builder mostra como pendente', () => {
  it('orçamento completo com itens não tem pendência', () => {
    expect(validateQuoteForm({ ...BASE, itemsCount: 1 })).toEqual([]);
  });

  it('lista cada campo vazio pelo nome que a tela traduz, inclusive os itens', () => {
    const errors = validateQuoteForm({
      clientId: '',
      contactId: '',
      paymentMethod: '',
      paymentTerms: '',
      deliveryTime: '',
      shippingType: '',
      shippingCost: 0,
      itemsCount: 0,
    });
    expect(errors).toEqual([
      'empresa',
      'contato',
      'forma_pagamento',
      'prazo_pagamento',
      'prazo_entrega',
      'frete',
      'itens',
    ]);
    expect(errors.filter((key) => !QUOTE_FIELD_LABELS[key])).toEqual([]);
  });

  it('FOB pré-negociado sem valor pede o valor do frete', () => {
    const errors = validateQuoteForm({ ...BASE, shippingType: 'fob_pre', itemsCount: 1 });
    expect(errors).toEqual(['valor_frete']);
  });
});
