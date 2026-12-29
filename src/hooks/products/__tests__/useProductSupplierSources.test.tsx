import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ rpc: vi.fn(), dbInvoke: vi.fn() }));
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: h.rpc }));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: h.dbInvoke }));

import { useProductSupplierSources } from '../useProductSupplierSources';

const LINHA = {
  supplier_id: 's1',
  supplier_sku: 'X1',
  your_price: null,
  list_price: 5,
  lead_time_days: 7,
  min_order_qty: 10,
  is_preferred: true,
  is_active: true,
  stock_main_warehouse: 60,
  stock_other_warehouses: 40,
};

describe('useProductSupplierSources', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.dbInvoke.mockReset().mockResolvedValue({ records: [{ id: 's1', name: 'XBZ' }] });
  });

  it('le o custo so pela RPC e junta as variantes por fornecedor', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { ...LINHA, cost_price: 4 },
        { ...LINHA, cost_price: 3.33 },
      ],
      error: null,
    });
    const { result } = renderHook(() => useProductSupplierSources('p1'));
    await waitFor(() => expect(result.current.sources).toHaveLength(1));

    expect(h.rpc).toHaveBeenCalledWith('fn_fontes_custo_produto', { p_product_id: 'p1' });
    expect(result.current.sources[0]).toMatchObject({
      supplier_name: 'XBZ',
      cost_price: 3.33,
      stock_quantity: 200,
    });
    expect(h.dbInvoke.mock.calls.every(([o]) => o.table === 'suppliers')).toBe(true);
  });

  it('papel sem permissao recebe zero linha e a lista fica vazia', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useProductSupplierSources('p1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.sources).toEqual([]);
    expect(h.dbInvoke).not.toHaveBeenCalled();
  });
});
