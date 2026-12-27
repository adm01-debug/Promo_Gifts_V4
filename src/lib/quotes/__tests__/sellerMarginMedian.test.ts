import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lerCustosVisiveis } from '../productCosts';
import { lerMedianaDeMargem } from '../sellerMarginMedian';

const mocks = vi.hoisted(() => ({
  custos: vi.fn(),
  rpc: vi.fn(),
  tabelas: new Map<string, unknown>(),
}));
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: mocks.rpc }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        in: () => q,
        order: () => q,
        limit: () => q,
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve({ data: mocks.tabelas.get(tabela), error: null }).then(ok),
      };
      return q;
    },
  },
}));

const item = (quoteId: string, productId: string, preco: number) => ({
  quote_id: quoteId,
  product_id: productId,
  quantity: 10,
  unit_price: preco,
  personalization_cost: 0,
  selected_packaging_unit_cost: null,
});

describe('margem do vendedor com custo', () => {
  beforeEach(() => {
    mocks.rpc.mockReset().mockReturnValue({ in: mocks.custos });
    mocks.custos.mockReset();
    mocks.tabelas.clear();
  });

  it('lê o custo só dos produtos pedidos e ignora vazio e zero', async () => {
    mocks.custos.mockResolvedValue({
      data: [
        { product_id: 'a', cost_price: 40 },
        { product_id: 'b', cost_price: null },
        { product_id: 'c', cost_price: 0 },
      ],
      error: null,
    });
    expect([...(await lerCustosVisiveis(['a', 'b', 'c']))]).toEqual([['a', 40]]);
    expect(mocks.custos).toHaveBeenCalledWith('product_id', ['a', 'b', 'c']);
  });

  it('volta vazio sem permissão, com erro ou sem produto', async () => {
    mocks.custos.mockResolvedValueOnce({ data: [], error: null });
    expect((await lerCustosVisiveis(['a'])).size).toBe(0);
    mocks.custos.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    expect((await lerCustosVisiveis(['a'])).size).toBe(0);
    mocks.rpc.mockClear();
    expect((await lerCustosVisiveis([])).size).toBe(0);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('a mediana é de margem real e pula orçamento com item sem custo', async () => {
    mocks.tabelas.set('quotes', [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }, { id: 'q4' }]);
    mocks.tabelas.set('quote_items', [
      item('q1', 'a', 100), // custo 40 -> 60%
      item('q2', 'a', 80), // 50%
      item('q3', 'a', 50), // 20%
      item('q4', 'a', 100),
      item('q4', 'sem-custo', 100),
    ]);
    mocks.custos.mockResolvedValue({ data: [{ product_id: 'a', cost_price: 40 }], error: null });
    expect(await lerMedianaDeMargem('v')).toBe(50);
  });

  it('sem custo visível não há mediana', async () => {
    mocks.tabelas.set('quotes', [{ id: 'q1' }]);
    mocks.tabelas.set('quote_items', [item('q1', 'a', 100)]);
    mocks.custos.mockResolvedValue({ data: [], error: null });
    expect(await lerMedianaDeMargem('v')).toBeNull();
  });
});
