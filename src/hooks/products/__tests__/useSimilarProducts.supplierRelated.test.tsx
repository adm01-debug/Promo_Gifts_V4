import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';
import type { Product } from '@/types/product-catalog';

const calls: Array<{ op: string; args: unknown[] }> = [];
let relatedRefs: unknown = null;
let relatedIds: Array<{ id: string }> = [];

function chain(result: () => unknown) {
  const q: Record<string, unknown> = {};
  for (const op of ['select', 'eq', 'in', 'neq', 'limit']) {
    q[op] = (...args: unknown[]) => {
      calls.push({ op, args });
      return q;
    };
  }
  q.maybeSingle = () => Promise.resolve({ data: result(), error: null });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: relatedIds, error: null }).then(ok);
  return q;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => chain(() => ({ related_references: relatedRefs })),
    rpc: () => Promise.resolve({ data: [], error: null }),
  },
}));

const dbInvoke = vi.fn();
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: (...a: unknown[]) => dbInvoke(...a) }));

import { useSimilarProducts } from '../useSimilarProducts';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

const product: Pick<Product, 'category_id' | 'id'> & { supplier: { id: string } } = {
  id: 'p1',
  category_id: 'c1',
  supplier: { id: 's1' },
};

describe('useSimilarProducts — nível 0: related_references do fornecedor (Medallion 4.3)', () => {
  beforeEach(() => {
    calls.length = 0;
    dbInvoke.mockReset();
  });

  it('usa as referências do fornecedor antes de qualquer outro nível', async () => {
    relatedRefs = ['94620', ' 94630 ', 7, ''];
    relatedIds = [{ id: 'r1' }];
    dbInvoke.mockResolvedValueOnce({
      records: [{ id: 'r1', name: 'Rel', sku: 'S', sale_price: 10, primary_image_url: 'i', supplier_id: 's1', stock_quantity: 1, brand: 'B', category_id: 'c1' }],
    });
    // @ts-expect-error — o hook só lê id, supplier.id e category_id
    const { result } = renderHook(() => useSimilarProducts(product), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((p) => p.id)).toEqual(['r1']);
    const inCall = calls.find((c) => c.op === 'in');
    expect(inCall?.args).toEqual(['supplier_reference', ['94620', '94630']]);
    expect(calls.some((c) => c.op === 'eq' && c.args[0] === 'supplier_id' && c.args[1] === 's1')).toBe(true);
    expect(dbInvoke).toHaveBeenCalledTimes(1);
  });

  it('sem referências, segue para os níveis antigos', async () => {
    relatedRefs = null;
    relatedIds = [];
    dbInvoke.mockResolvedValue({ records: [] });
    // @ts-expect-error — o hook só lê id, supplier.id e category_id
    const { result } = renderHook(() => useSimilarProducts(product), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(calls.some((c) => c.op === 'in')).toBe(false);
    expect(dbInvoke).toHaveBeenCalled();
  });
});
