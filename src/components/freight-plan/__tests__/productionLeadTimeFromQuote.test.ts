import { describe, expect, it } from 'vitest';
import {
  buildQuoteLeadTimeSnapshot,
  parseRequestedDeliveryDate,
  parseSelectorDeliveryTime,
} from '../productionLeadTimeFromQuote';

describe('parseRequestedDeliveryDate', () => {
  it('extrai a data do formato date: do builder', () => {
    expect(parseRequestedDeliveryDate('date:2026-12-24')).toBe('2026-12-24');
  });

  it('recusa chave do seletor, data malformada e nulo', () => {
    expect(parseRequestedDeliveryDate('21_dias')).toBeNull();
    expect(parseRequestedDeliveryDate('date:24/12/2026')).toBeNull();
    expect(parseRequestedDeliveryDate(null)).toBeNull();
    expect(parseRequestedDeliveryDate(undefined)).toBeNull();
  });
});

describe('parseSelectorDeliveryTime', () => {
  it('converte a chave do seletor em dias', () => {
    expect(parseSelectorDeliveryTime('21_dias')).toEqual({ days: 21 });
  });

  it('ignora data explícita, texto solto e zero', () => {
    expect(parseSelectorDeliveryTime('date:2026-12-24')).toBeNull();
    expect(parseSelectorDeliveryTime('após aprovação')).toBeNull();
    expect(parseSelectorDeliveryTime('0_dias')).toBeNull();
  });
});

describe('buildQuoteLeadTimeSnapshot', () => {
  it('modo data: usa a data pedida e mantém o seletor vazio', () => {
    const snap = buildQuoteLeadTimeSnapshot({
      delivery_time: 'date:2026-12-24',
      items: [{ product_id: 'p1', quantity: 10 }],
    });
    expect(snap.mode).toBe('data');
    expect(snap.requestedDate).toBe('2026-12-24');
    expect(snap.estimatedDeliveryDays).toBeNull();
    expect(snap.items).toEqual([{ productId: 'p1', quantity: 10, personalizations: [] }]);
  });

  it('modo prazo: usa os dias do seletor e sem data pedida', () => {
    const snap = buildQuoteLeadTimeSnapshot({
      delivery_time: '28_dias',
      items: [{ product_id: 'p1', quantity: 5 }],
    });
    expect(snap.mode).toBe('prazo');
    expect(snap.requestedDate).toBeNull();
    expect(snap.estimatedDeliveryDays).toBe(28);
  });

  it('leva técnica, local e quantidade personalizada de cada personalização', () => {
    const snap = buildQuoteLeadTimeSnapshot({
      delivery_time: null,
      items: [
        {
          product_id: 'p1',
          quantity: 100,
          personalizations: [
            { technique_id: 't1', location_code: 'LADO-A', personalized_quantity: 80 },
            { technique_id: null, location_code: null, personalized_quantity: 0 },
          ],
        },
      ],
    });
    expect(snap.items[0].personalizations).toEqual([
      { techniqueId: 't1', locationCode: 'LADO-A', quantity: 80 },
      { techniqueId: null, locationCode: null, quantity: null },
    ]);
  });

  it('mantém item sem produto para o card avisar que ficou fora do cálculo', () => {
    const snap = buildQuoteLeadTimeSnapshot({
      items: [{ product_id: null, quantity: 3 }],
    });
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0].productId).toBeNull();
    expect(snap.mode).toBe('prazo');
  });

  it('orçamento sem itens gera lista vazia', () => {
    const snap = buildQuoteLeadTimeSnapshot({});
    expect(snap.items).toEqual([]);
  });
});