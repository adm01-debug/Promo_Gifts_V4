import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { KitItem } from '@/lib/kit-builder';
import { applyItemStock } from '../applyItemStock';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), warn, error: vi.fn(), log: vi.fn() },
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const items = [{ id: 'p1' }, { id: 'p2' }] as KitItem[];
const variant = (product_id: string, stock_quantity: number | null) => ({
  id: `v-${product_id}`,
  product_id,
  stock_quantity,
});

describe('applyItemStock', () => {
  beforeEach(() => {
    warn.mockClear();
  });

  it('falha na consulta marca tudo como desconhecido e registra quantos', () => {
    const result = applyItemStock(items, undefined, true);

    expect(result.map((i) => i.stock)).toEqual([null, null]);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { product_count: 2 });
  });

  it('registra só os produtos sem saldo conhecido', () => {
    const result = applyItemStock(items, [variant('p1', 5), variant('p2', null)], false);

    expect(result.map((i) => i.stock)).toEqual([5, null]);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { product_count: 1 });
  });

  it('não registra nada quando todos têm saldo, nem enquanto carrega', () => {
    applyItemStock(items, [variant('p1', 5), variant('p2', 0)], false);
    applyItemStock(items, undefined, false);

    expect(warn).not.toHaveBeenCalled();
  });

  it('recarga que falha mantém o estoque que já estava na tela', () => {
    const result = applyItemStock(items, [variant('p1', 5), variant('p2', 0)], true);

    expect(result.map((i) => i.stock)).toEqual([5, 0]);
  });
});
