import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchItemEngraving,
  fetchStoredItemEngraving,
  fetchSupplyRules,
  saveSupplyRule,
} from '../api';

const h = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as { code: string } | null },
  written: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/supabase-untyped', () => {
  const builder = {
    select: () => builder,
    eq: () => builder,
    in: () => builder,
    update: (row: unknown) => {
      h.written(row);
      return builder;
    },
    insert: (row: unknown) => {
      h.written(row);
      return builder;
    },
    then: (resolve: (value: unknown) => unknown) => resolve(h.result),
  };
  return { untypedFrom: () => builder, untypedRpc: () => Promise.resolve(h.result) };
});

const query = { productId: 'p1', variantId: null, techniqueGroup: null, quantity: 100 };
const response = {
  mode: 'inclusa',
  included_text: 'Laser',
  supplier_lead_days: 10,
  min_quantity: 50,
  sale_unit_extra: 1.5,
  rule_id: 'r1',
  origem: 'fornecedor',
  bloqueio: '',
  unit_cost: 9,
};

beforeEach(() => {
  h.result = { data: null, error: null };
  h.written.mockClear();
});

describe('leitura da gravação do fornecedor', () => {
  it('sem a tabela, a função ou a coluna, devolve indisponível', async () => {
    h.result = { data: null, error: { code: 'PGRST205' } };
    expect(await fetchSupplyRules()).toBeNull();
    h.result = { data: null, error: { code: 'PGRST202' } };
    expect(await fetchItemEngraving(query)).toBeNull();
    h.result = { data: null, error: { code: '42703' } };
    expect((await fetchStoredItemEngraving(['i1'])).size).toBe(0);
  });

  it('outro erro do banco sobe', async () => {
    h.result = { data: null, error: { code: '42501' } };
    await expect(fetchSupplyRules()).rejects.toMatchObject({ code: '42501' });
  });

  it('descarta campo a mais e recusa resposta fora do formato', async () => {
    h.result = { data: response, error: null };
    const result = await fetchItemEngraving(query);
    expect(result).toMatchObject({ bloqueio: null, sale_unit_extra: 1.5 });
    expect(result).not.toHaveProperty('unit_cost');
    h.result = { data: { ...response, sale_unit_extra: null }, error: null };
    await expect(fetchItemEngraving(query)).rejects.toThrow();
    h.result = { data: { ...response, mode: 'gratis' }, error: null };
    await expect(fetchItemEngraving(query)).rejects.toThrow();
  });

  it('gravação sem linha atingida é erro, e custo não sobrescreve a origem do preço', async () => {
    h.result = { data: [], error: null };
    await expect(saveSupplyRule({ is_active: false }, 'r1')).rejects.toThrow('permissão');
    h.result = { data: [{ id: 'r1' }], error: null };
    await saveSupplyRule({ mode: 'custo', price_source: null }, 'r1');
    expect(h.written).toHaveBeenLastCalledWith({ mode: 'custo' });
  });
});
