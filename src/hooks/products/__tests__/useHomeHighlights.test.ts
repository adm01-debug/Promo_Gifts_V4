import { beforeEach, describe, expect, it, vi } from 'vitest';

const order = vi.fn();
const select = vi.fn(() => ({ order }));
const untypedFrom = vi.fn(() => ({ select }));

vi.mock('@/lib/supabase-untyped', () => ({ untypedFrom: (t: string) => untypedFrom(t) }));

import { fetchHomeHighlights } from '../useHomeHighlights';

describe('fetchHomeHighlights', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('consulta a view de destaques e devolve as linhas', async () => {
    const rows = [{ novelty_id: 'n1', product_id: 'p1', product_name: 'Caneta' }];
    order.mockResolvedValue({ data: rows, error: null });
    await expect(fetchHomeHighlights()).resolves.toEqual(rows);
    expect(untypedFrom).toHaveBeenCalledWith('vw_novelties_home_highlights');
  });

  it('degrada para lista vazia em erro (anon sem SELECT não derruba a home)', async () => {
    order.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await expect(fetchHomeHighlights()).resolves.toEqual([]);
  });

  it('devolve lista vazia quando a view não tem linhas', async () => {
    order.mockResolvedValue({ data: null, error: null });
    await expect(fetchHomeHighlights()).resolves.toEqual([]);
  });
});
