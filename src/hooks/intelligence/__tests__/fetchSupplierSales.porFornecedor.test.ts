import { describe, expect, it, vi } from 'vitest';

const tables = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]> }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'gte', 'in', 'order', 'range']) b[m] = () => b;
      b.then = (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
        Promise.resolve({ data: tables.rows[table] ?? [], error: null }).then(ok, fail);
      return b;
    },
  },
}));

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: vi.fn().mockResolvedValue({
    records: [
      { id: 'p1', supplier_id: 's1', supplier_reference: 'REF-1' },
      { id: 'p2', supplier_id: 's1', supplier_reference: 'REF-2' },
      { id: 'p3', supplier_id: null, supplier_reference: 'REF-3' },
    ],
  }),
}));

import { fetchSupplierSales } from '../useCommercialIntelligence.helpers';

describe('vendas por fornecedor', () => {
  it('soma os produtos do mesmo fornecedor e mostra o nome dele', async () => {
    tables.rows.order_items = [
      { product_id: 'p1', product_name: 'a', quantity: 2, unit_price: 10 },
      { product_id: 'p2', product_name: 'b', quantity: 1, unit_price: 5 },
      { product_id: 'p3', product_name: 'c', quantity: 1, unit_price: 1 },
    ];
    tables.rows.v_suppliers_public = [{ id: 's1', name: 'SPOT' }];

    const rows = await fetchSupplierSales({ productIds: null, since: '2026-01-01' });

    expect(rows).toEqual([
      { supplierName: 'SPOT', orderCount: 2, revenue: 25, productCount: 2 },
      { supplierName: 'Sem fornecedor', orderCount: 1, revenue: 1, productCount: 1 },
    ]);
  });
});
