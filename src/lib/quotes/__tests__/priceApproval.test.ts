import { describe, expect, it } from 'vitest';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  isPriceApprovalRequired,
  localPriceReasons,
  priceApprovalRefusal,
  priceReasonLabel,
  quoteSaveError,
} from '../priceApproval';

const item = (x: Partial<QuoteItem> = {}): QuoteItem => ({
  product_id: 'p1',
  product_name: 'Caneta',
  quantity: 10,
  unit_price: 5,
  ...x,
});
const gravacao = (total: number) => ({
  technique_id: 't',
  technique_name: 'Laser',
  total_cost: total,
});

describe('localPriceReasons', () => {
  it('item de catálogo com gravação cobrada não pede nada', () => {
    const items = [item({ personalizations: [gravacao(50)] }), item()];
    expect(localPriceReasons(items, 'pede_aprovacao', false)).toEqual([]);
  });

  it('acusa item à mão e gravação de graça', () => {
    const items = [item({ product_id: '' }), item({ personalizations: [gravacao(0)] })];
    expect(localPriceReasons(items, 'pede_aprovacao', false)).toEqual([
      'item_manual',
      'gravacao_sem_custo',
    ]);
  });

  it('chave em livre e gestão não pedem', () => {
    const items = [item({ product_id: '' })];
    expect(localPriceReasons(items, 'livre', false)).toEqual([]);
    expect(localPriceReasons(items, 'pede_aprovacao', true)).toEqual([]);
  });
});

describe('recusa do servidor', () => {
  const recusa = {
    hint: 'precisa_aprovacao',
    message: 'Precisa de aprovação: item digitado à mão.',
  };

  it('só a recusa que pede aprovação ganha tipo próprio, com o texto do banco', () => {
    const e = quoteSaveError(recusa, 'genérico');
    expect(isPriceApprovalRequired(e)).toBe(true);
    expect(e.message).toBe(recusa.message);
    for (const outro of [{ hint: 'pedido_pendente', message: 'x' }, { message: 'x' }, null, 'x']) {
      const comum = quoteSaveError(outro, 'genérico');
      expect(isPriceApprovalRequired(comum)).toBe(false);
      expect(comum.message).toBe('genérico');
    }
  });

  it('a recusa vale para os itens enviados', () => {
    const items = [item()];
    const error = quoteSaveError(recusa, '');
    expect(priceApprovalRefusal({ error, variables: { items } })).toEqual({
      message: recusa.message,
      items,
    });
    expect(priceApprovalRefusal({ error: new Error('x'), variables: { items } })).toBeNull();
    expect(priceApprovalRefusal({ error: null })).toBeNull();
  });
});

it('motivo desconhecido aparece como veio', () => {
  expect(priceReasonLabel('item_manual')).toBe('Item digitado à mão');
  expect(priceReasonLabel('novo')).toBe('novo');
});
