/**
 * useDimensionQuality — linhas das views sem `product_id`/`id` não identificam
 * produto e são descartadas; as demais passam intactas.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';

import { useDimensionQuality } from '../useDimensionQuality';

const audit = (productId: string | null, sku: string) => ({
  product_id: productId,
  sku,
  name: sku,
  supplier_name: null,
  is_active: true,
  dimensions_source: null,
  length_cm: null,
  width_cm: null,
  height_cm: null,
  weight_g: null,
  sem_dimensoes: true,
  dimensoes_completas: false,
  sem_fonte: true,
  status_qualidade: 'VAZIO',
});

const divergence = (id: string | null, sku: string) => ({ id, sku, severity: 'critical' });

vi.mock('@/integrations/supabase/client', () => {
  const cadeia = (view: string) => {
    const resultado =
      view === 'v_dimensions_source_divergence'
        ? { data: [divergence('d1', 'A'), divergence(null, 'B')], error: null, count: 3 }
        : { data: [audit('p1', 'A'), audit(null, 'B')], error: null, count: 3 };
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'in', 'order', 'limit', 'returns']) q[m] = () => q;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(ok(resultado));
    return q;
  };
  return { supabase: { from: (view: string) => cadeia(view) } };
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('useDimensionQuality', () => {
  it('descarta linhas sem product_id/id e mantém os totais do banco', async () => {
    const { result } = renderHook(() => useDimensionQuality(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const data = result.current.data!;
    expect(data.acaoNecessaria.map((r) => r.product_id)).toEqual(['p1']);
    expect(data.divergencias.map((r) => r.id)).toEqual(['d1']);
    expect(data.totalAcaoNecessaria).toBe(3);
    expect(data.truncado).toBe(true);
    expect(data.ativosSemDimensoes).toBe(3);
    expect(data.ativosPorStatus.VAZIO).toBe(3);
  });
});
