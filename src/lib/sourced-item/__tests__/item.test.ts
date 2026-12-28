import { describe, expect, it } from 'vitest';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import {
  buildSourcedQuoteItem,
  clientTotal,
  lineAmount,
  newLineReference,
  ON_REQUEST_LABEL,
  pricingPatch,
  sourcedCopyFields,
  sourcedPayload,
} from '../item';
import type { SaveResult } from '../types';

const result = (over: Partial<SaveResult> = {}): SaveResult => ({
  sourced_item_id: 'si-1',
  sourced_cost_id: 'sc-1',
  name: 'Caixa de teste',
  price_status: 'firme',
  unit_price: 99,
  ...over,
});

const catalog: QuoteItem = { product_id: 'p1', product_name: 'Caneta', quantity: 1, unit_price: 3 };
const fmt = (v: number) => `R$ ${v}`;

describe('linha de item cotado', () => {
  it('monta a linha com o preço do banco, sem produto e com código próprio', () => {
    const item = buildSourcedQuoteItem(result(), 10, { supplier_name: 'Fornecedor X' });
    expect(item).toMatchObject({
      product_id: '',
      product_name: 'Caixa de teste',
      color_name: 'Única',
      quantity: 10,
      unit_price: 99,
      price_status: 'firme',
      sourced_item_id: 'si-1',
      sourced_cost_id: 'sc-1',
    });
    expect(item.product_sku).toMatch(/^IT-[0-9A-F]{6}$/);
    expect(newLineReference()).not.toBe(newLineReference());
  });

  it('em confirmação fica sem valor mesmo que venha um número', () => {
    expect(
      pricingPatch(result({ price_status: 'a_confirmar', unit_price: 50, sourced_cost_id: null })),
    ).toEqual({ price_status: 'a_confirmar', sourced_cost_id: null, unit_price: 0 });
    expect(pricingPatch(result({ unit_price: null })).price_status).toBe('a_confirmar');
  });

  it('nunca escreve zero para o item em confirmação', () => {
    const pending = { sourced_item_id: 'si-1', price_status: 'a_confirmar' as const };
    expect(lineAmount(pending, 0, fmt)).toBe(ON_REQUEST_LABEL);
    expect(lineAmount(catalog, 3, fmt)).toBe('R$ 3');
    expect(clientTotal([pending], 0, fmt)).toEqual({ note: null, value: ON_REQUEST_LABEL });
    expect(clientTotal([pending, catalog], 3, fmt)).toEqual({
      note: 'sem o item em confirmação',
      value: 'R$ 3',
    });
    expect(clientTotal([pending, pending, catalog], 3, fmt).note).toBe(
      'sem os itens em confirmação',
    );
    expect(clientTotal([catalog], 3, fmt)).toEqual({ note: null, value: 'R$ 3' });
  });

  it('manda os campos novos ao banco só no item cotado', () => {
    expect(sourcedPayload(catalog)).toEqual({});
    expect(sourcedPayload(buildSourcedQuoteItem(result(), 1, {}))).toEqual({
      product_id: null,
      sourced_item_id: 'si-1',
      sourced_cost_id: 'sc-1',
    });
  });

  it('a cópia do orçamento leva a cotação e ganha código novo', () => {
    const item = buildSourcedQuoteItem(result(), 1, {});
    const copy = sourcedCopyFields(item);
    expect(copy).toMatchObject({ sourced_item_id: 'si-1', price_status: 'firme' });
    expect(copy.product_sku).not.toBe(item.product_sku);
    expect(sourcedCopyFields(catalog)).toEqual({});
  });
});
