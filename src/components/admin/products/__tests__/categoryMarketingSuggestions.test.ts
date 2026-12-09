import { beforeEach, describe, expect, it, vi } from 'vitest';

type Result = { data: unknown; error: { message: string } | null };
const h = vi.hoisted(() => ({
  results: {} as Record<string, unknown>,
  selectMarketingOption: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  function builder(table: string) {
    const proxy: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order']) proxy[m] = () => proxy;
    proxy.maybeSingle = () => Promise.resolve(h.results[table] as Result);
    proxy.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(h.results[table] as Result).then(resolve, reject);
    return proxy;
  }
  return { supabase: { from: (t: string) => builder(t) } };
});

vi.mock('../productMarketingData', () => ({ selectMarketingOption: h.selectMarketingOption }));

import {
  applyCategorySuggestions,
  fetchCategoryMarketingSuggestions,
  pendingSuggestions,
} from '../categoryMarketingSuggestions';

beforeEach(() => {
  h.selectMarketingOption.mockReset();
  h.results = {
    products: { data: { category_id: 'cat-1' }, error: null },
    category_commemorative_dates: {
      data: [
        { commemorative_date_id: 'd1', is_primary: false, relevance_score: 5, commemorative_dates: { name: 'Natal' } },
        { commemorative_date_id: 'd2', is_primary: true, relevance_score: 9, commemorative_dates: { name: 'Dia dos Pais' } },
      ],
      error: null,
    },
    category_target_audiences: {
      data: [{ target_audience_id: 't1', is_primary: true, relevance_score: 8, target_audiences: { name: 'Executivo' } }],
      error: null,
    },
  };
});

describe('fetchCategoryMarketingSuggestions', () => {
  it('lê datas e públicos da categoria do produto, mais relevantes primeiro', async () => {
    const s = await fetchCategoryMarketingSuggestions('p1');
    expect(s.categoryId).toBe('cat-1');
    expect(s.datasComemorativas.map((d) => d.name)).toEqual(['Dia dos Pais', 'Natal']);
    expect(s.publicoAlvo.map((p) => p.name)).toEqual(['Executivo']);
  });

  it('produto sem categoria não sugere nada (estado vazio)', async () => {
    h.results.products = { data: { category_id: null }, error: null };
    const s = await fetchCategoryMarketingSuggestions('p1');
    expect(s).toEqual({ categoryId: null, publicoAlvo: [], datasComemorativas: [] });
  });

  it('erro de leitura propaga', async () => {
    h.results.category_target_audiences = { data: null, error: { message: 'boom' } };
    await expect(fetchCategoryMarketingSuggestions('p1')).rejects.toThrow('boom');
  });
});

describe('pendingSuggestions / applyCategorySuggestions', () => {
  const sug = (id: string) => ({ optionId: id, name: id, isPrimary: false, relevanceScore: 5 });

  it('ignora o que o produto já tem ativo e conta vínculo desligado como pendente', () => {
    const pending = pendingSuggestions(
      [sug('d1'), sug('d2'), sug('d3')],
      [
        { id: 'l1', optionId: 'd1', source: 'manual', isActive: true },
        { id: 'l2', optionId: 'd2', source: 'category', isActive: false },
      ],
    );
    expect(pending.map((p) => p.optionId)).toEqual(['d2', 'd3']);
  });

  it('aplica pelo fluxo atual (religa o desligado, cria o novo) e segue após falha', async () => {
    h.selectMarketingOption.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('sem permissão'));
    const off = { id: 'l2', optionId: 'd2', source: 'category', isActive: false };
    const result = await applyCategorySuggestions(
      'p1',
      { publicoAlvo: [sug('t1')], datasComemorativas: [sug('d2')] },
      { publicoAlvo: [], datasComemorativas: [off] },
    );
    expect(h.selectMarketingOption).toHaveBeenNthCalledWith(1, 'p1', 'publicoAlvo', 't1', undefined);
    expect(h.selectMarketingOption).toHaveBeenNthCalledWith(2, 'p1', 'datasComemorativas', 'd2', off);
    expect(result).toMatchObject({ applied: 1, failed: 1 });
    expect((result.firstError as Error).message).toBe('sem permissão');
  });
});
