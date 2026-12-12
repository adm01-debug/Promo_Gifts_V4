import { describe, it, expect } from 'vitest';
import { parseNavigationPatterns } from '../useNavigationPatterns';

describe('parseNavigationPatterns', () => {
  it('converte o jsonb da RPC no modelo do painel', () => {
    const r = parseNavigationPatterns({
      period_days: 30,
      total_events: '69',
      top_sources: [{ path: '/produtos', hits: 5 }],
      top_buttons: [{ button: 'Início', hits: 3 }],
      product_navigation: {
        exits_from_product_pages: 4,
        returned_to_home: 1,
        exits_from_quote_creation: 2,
      },
    });
    expect(r).toEqual({
      periodDays: 30,
      totalEvents: 69,
      topSources: [{ path: '/produtos', hits: 5 }],
      topButtons: [{ button: 'Início', hits: 3 }],
      exitsFromProductPages: 4,
      returnedToHome: 1,
      exitsFromQuoteCreation: 2,
    });
  });

  it('jsonb_agg sem linhas (null) e contagens nulas viram lista vazia e zero', () => {
    const r = parseNavigationPatterns({
      total_events: 0,
      top_sources: null,
      top_buttons: null,
      product_navigation: {
        exits_from_product_pages: null,
        returned_to_home: null,
        exits_from_quote_creation: null,
      },
    });
    expect(r.topSources).toEqual([]);
    expect(r.topButtons).toEqual([]);
    expect(r.exitsFromProductPages).toBe(0);
  });

  it('descarta linhas sem caminho/botão', () => {
    const r = parseNavigationPatterns({
      total_events: 2,
      top_sources: [{ path: '', hits: 1 }, { hits: 1 }, { path: '/a', hits: 1 }],
      top_buttons: [{ button: null, hits: 1 }],
    });
    expect(r.topSources).toEqual([{ path: '/a', hits: 1 }]);
    expect(r.topButtons).toEqual([]);
  });

  it('lança com { error } ou payload inválido', () => {
    expect(() => parseNavigationPatterns({ error: 'Acesso negado' })).toThrow();
    expect(() => parseNavigationPatterns(null)).toThrow();
  });
});
