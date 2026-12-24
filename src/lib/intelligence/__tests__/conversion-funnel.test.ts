import { describe, it, expect } from 'vitest';
import { buildDemoFunnel, parseConversionFunnel } from '../conversion-funnel';

describe('parseConversionFunnel', () => {
  it('mapeia as 4 etapas pelo número do passo, mesmo fora de ordem', () => {
    const r = parseConversionFunnel({
      funnel: [
        { step: 4, value: 5, growth_pct: null, conversion_from_prev: 20 },
        { step: 1, value: 100, growth_pct: 10.5, conversion_from_prev: null },
        { step: 2, value: 300, growth_pct: -5, conversion_from_prev: 300, unique_products: 80 },
        { step: 3, value: 25, growth_pct: null, conversion_from_prev: 31.3 },
      ],
    });
    expect(r.stages.searches).toEqual({ count: 100, growthPct: 10.5, conversionFromPrev: null });
    expect(r.stages.views.conversionFromPrev).toBe(300);
    expect(r.stages.quotes.growthPct).toBeNull();
    expect(r.stages.orders.count).toBe(5);
    expect(r.uniqueProducts).toBe(80);
  });

  it('aceita números vindos como string (jsonb numeric)', () => {
    const r = parseConversionFunnel({ funnel: [{ step: 1, value: '12', growth_pct: '3.5' }] });
    expect(r.stages.searches.count).toBe(12);
    expect(r.stages.searches.growthPct).toBe(3.5);
  });

  it('lança quando a função devolveu { error }', () => {
    expect(() => parseConversionFunnel({ error: 'Acesso negado', funnel: [] })).toThrow();
  });

  it('lança com payload vazio, nulo ou sem etapas', () => {
    expect(() => parseConversionFunnel(null)).toThrow();
    expect(() => parseConversionFunnel({})).toThrow();
    expect(() => parseConversionFunnel({ funnel: [] })).toThrow();
  });
});

describe('buildDemoFunnel', () => {
  it('calcula a taxa sobre a etapa anterior e evita divisão por zero', () => {
    const r = buildDemoFunnel({ searches: 200, views: 100, quotes: 10, orders: 0 });
    expect(r.stages.views.conversionFromPrev).toBe(50);
    expect(r.stages.quotes.conversionFromPrev).toBe(10);
    expect(r.stages.orders.conversionFromPrev).toBe(0);
    expect(
      buildDemoFunnel({ searches: 0, views: 0, quotes: 0, orders: 0 }).stages.views
        .conversionFromPrev,
    ).toBeNull();
  });
});
