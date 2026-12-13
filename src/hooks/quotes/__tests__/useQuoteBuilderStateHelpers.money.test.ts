/**
 * Testes diretos dos helpers de dinheiro que o builder do orçamento usa para
 * montar e restaurar itens.
 *
 * O inventário `docs/qa/hooks-sem-teste.md` apontava este arquivo como o único
 * helper de dinheiro grande exercitado apenas de forma indireta. Aqui os
 * caminhos que mexem em preço são chamados direto: preço unitário, mínimo do
 * fornecedor, área de personalização e restauração de desconto/frete ao abrir
 * um orçamento salvo.
 */
import { describe, expect, it, vi } from 'vitest';

const { loggerWarn } = vi.hoisted(() => ({ loggerWarn: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  logger: { warn: loggerWarn, error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import type { Quote } from '@/hooks/quotes';
import {
  applyLoadedQuote,
  buildSimulatorQuoteItem,
  buildUrlParamQuoteItem,
  mapCartItemsToQuoteItems,
  mapCollectionProductsToQuoteItems,
  parseUrlItemsParam,
  type LoadedQuoteSetters,
} from '../useQuoteBuilderState.helpers';

function criarSetters(): LoadedQuoteSetters {
  return {
    setClientId: vi.fn(),
    setContactId: vi.fn(),
    setValidUntil: vi.fn(),
    setValidityDays: vi.fn(),
    setNotes: vi.fn(),
    setQuoteNumber: vi.fn(),
    setCurrentStatus: vi.fn(),
    setContactInfo: vi.fn(),
    setCompanyInfo: vi.fn(),
    setDiscountType: vi.fn(),
    setDiscountValue: vi.fn(),
    setNegotiationMarkup: vi.fn(),
    setPaymentMethod: vi.fn(),
    setPaymentTerms: vi.fn(),
    setShippingType: vi.fn(),
    setShippingCost: vi.fn(),
    setFreightMixMode: vi.fn(),
    setShowFreightPlanToClient: vi.fn(),
    setFreightPlanValue: vi.fn(),
    setDeliveryMode: vi.fn(),
    setDeliveryDate: vi.fn(),
    setDeliveryTime: vi.fn(),
    setEstimatedDeliveryDays: vi.fn(),
    setItems: vi.fn(),
    baselineUpdatedAtRef: { current: null },
    quoteVersionRef: { current: null },
  };
}

describe('buildSimulatorQuoteItem', () => {
  it('sem produto nao cria item', () => {
    expect(buildSimulatorQuoteItem({ quantity: 10 })).toBeNull();
  });

  it('leva preco unitario e minimo do fornecedor para o item', () => {
    const r = buildSimulatorQuoteItem({
      product: { id: 'p1', name: 'Caneca', sku: 'CAN-01', price: 12.5, minQuantity: 50 },
      quantity: 120,
    });
    expect(r?.item.unit_price).toBe(12.5);
    expect(r?.item.quantity).toBe(120);
    expect(r?.item.min_quantity).toBe(50);
    expect(r?.item.product_sku).toBe('CAN-01');
  });

  it('produto sem preco entra com zero, nunca undefined', () => {
    const r = buildSimulatorQuoteItem({ product: { id: 'p1', name: 'Caneca' }, quantity: 5 });
    expect(r?.item.unit_price).toBe(0);
    expect(r?.item.quantity).toBe(5);
  });

  it('personalizacao calcula area em cm2 e preserva setup, unitario e total', () => {
    const r = buildSimulatorQuoteItem({
      product: { id: 'p1', name: 'Caneca', price: 10 },
      quantity: 100,
      personalizations: [
        {
          technique: { id: 't1', name: 'Serigrafia' },
          location: { locationCode: 'FR', locationName: 'Frente' },
          specs: { colors: 2, width: 5, height: 4 },
          pricing: { setupPrice: 80, unitPrice: 1.2, totalPrice: 200 },
        },
      ],
    });
    const p = r!.item.personalizations![0];
    expect(p.area_cm2).toBe(20);
    expect(p.colors_count).toBe(2);
    expect(p.setup_cost).toBe(80);
    expect(p.unit_cost).toBe(1.2);
    expect(p.total_cost).toBe(200);
    expect(p.location_name).toBe('Frente');
  });

  it('sem local explicito usa Frente e no minimo 1 cor', () => {
    const r = buildSimulatorQuoteItem({
      product: { id: 'p1', name: 'Caneca' },
      personalizations: [{ technique: { id: 't1', name: 'Laser' }, specs: { colors: 0 } }],
    });
    const p = r!.item.personalizations![0];
    expect(p.location_name).toBe('Frente');
    expect(p.colors_count).toBe(1);
    expect(p.area_cm2).toBe(0);
  });
});

describe('pre-fill de carrinho, colecao e URL', () => {
  it('carrinho preserva preco, quantidade e minimo; campo vazio vira undefined', () => {
    const [item] = mapCartItemsToQuoteItems([
      {
        product_id: 'p1',
        product_name: 'Squeeze',
        quantity: 30,
        unit_price: 8.9,
        min_quantity: 25,
        color_name: '',
      },
    ]);
    expect(item.unit_price).toBe(8.9);
    expect(item.quantity).toBe(30);
    expect(item.min_quantity).toBe(25);
    expect(item.color_name).toBeUndefined();
    expect(item.personalizations).toEqual([]);
  });

  it('colecao: quantidade zero vira 1 e minimo nulo vira undefined', () => {
    const [item] = mapCollectionProductsToQuoteItems([
      {
        product_id: 'p1',
        product_name: 'Garrafa',
        unit_price: 0,
        quantity: 0,
        min_quantity: null,
      },
    ]);
    expect(item.quantity).toBe(1);
    expect(item.unit_price).toBe(0);
    expect(item.min_quantity).toBeUndefined();
  });

  it('parseUrlItemsParam converte preco em texto e quantidade zero em 1', () => {
    const [item] = parseUrlItemsParam([
      JSON.stringify({ product_id: 'p1', product_name: 'Kit', product_price: '19.90', quantity: 0 }),
    ]);
    expect(item.unit_price).toBe(19.9);
    expect(item.quantity).toBe(1);
  });

  it('parseUrlItemsParam: quantidade nao numerica nao gera NaN no orcamento', () => {
    const [item] = parseUrlItemsParam([
      JSON.stringify({ product_id: 'p1', product_name: 'Kit', quantity: 'tres' }),
    ]);
    expect(item.quantity).toBe(1);
    expect(Number.isNaN(item.quantity)).toBe(false);
  });

  it('buildUrlParamQuoteItem aceita product_id e productId, e nao cria item sem produto', () => {
    expect(buildUrlParamQuoteItem(new URLSearchParams({}))).toBeNull();
    const porId = buildUrlParamQuoteItem(new URLSearchParams({ product_id: 'p1', product_price: '9,90' }));
    expect(porId?.productId).toBe('p1');
    expect(porId?.newItem.unit_price).toBe(9);
    const porCamel = buildUrlParamQuoteItem(new URLSearchParams({ productId: 'p2' }));
    expect(porCamel?.newItem.product_id).toBe('p2');
    expect(porCamel?.newItem.quantity).toBe(1);
  });

  it('buildUrlParamQuoteItem: minimo invalido na URL cai para 1, nunca NaN', () => {
    const r = buildUrlParamQuoteItem(new URLSearchParams({ product_id: 'p1', min_quantity: 'abc' }));
    expect(r?.newItem.quantity).toBe(1);
    const vazio = buildUrlParamQuoteItem(new URLSearchParams({ product_id: 'p1', min_quantity: '' }));
    expect(vazio?.newItem.quantity).toBe(1);
  });
});

describe('applyLoadedQuote restaura o que decide dinheiro', () => {
  const base = {
    id: 'q1',
    status: 'draft',
    items: [],
  } as unknown as Quote;

  it('desconto percentual vence valor absoluto e avisa no log', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, discount_percent: 12, discount_amount: 300 } as Quote, s);
    expect(s.setDiscountType).toHaveBeenCalledWith('percent');
    expect(s.setDiscountValue).toHaveBeenCalledWith(12);
    expect(loggerWarn).toHaveBeenCalledTimes(1);
  });

  it('desconto em valor absoluto e usado quando nao ha percentual', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, discount_amount: 300 } as Quote, s);
    expect(s.setDiscountType).toHaveBeenCalledWith('amount');
    expect(s.setDiscountValue).toHaveBeenCalledWith(300);
  });

  it('frete zero (CIF) e restaurado e nao confundido com ausencia', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, shipping_cost: 0 } as Quote, s);
    expect(s.setShippingCost).toHaveBeenCalledWith(0);
  });

  it('plano de frete antigo nao sobe para a tela', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, freight_plan: { status: 'ok', volumes: [] } } as Quote, s);
    expect(s.setFreightPlanValue).toHaveBeenCalledWith(null);
  });

  it('guarda baseline e versao para o lock otimista', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, updated_at: '2026-12-13T10:00:00Z', version: 7 } as Quote, s);
    expect(s.baselineUpdatedAtRef.current).toBe('2026-12-13T10:00:00Z');
    expect(s.quoteVersionRef.current).toBe(7);
  });

  it('prazo de producao salvo volta para o campo de dias uteis', () => {
    const s = criarSetters();
    applyLoadedQuote({ ...base, estimated_delivery_days: 18 } as Quote, s);
    expect(s.setEstimatedDeliveryDays).toHaveBeenCalledWith(18);
  });
});