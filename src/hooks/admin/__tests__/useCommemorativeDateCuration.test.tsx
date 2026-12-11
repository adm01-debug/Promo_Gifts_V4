import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  CurationWriteDeniedError,
  clampMatchScore,
  useCurationMutations,
} from '../useCommemorativeDateCuration';

const h = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  let result: { data: unknown; error: unknown } = { data: [], error: null };
  const make = (table: string) => {
    const b: Record<string, unknown> = {};
    for (const method of ['insert', 'upsert', 'delete', 'eq', 'select']) {
      b[method] = vi.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return b;
      });
    }
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return b;
  };
  return {
    calls,
    setResult: (r: { data: unknown; error: unknown }) => {
      result = r;
    },
    from: vi.fn((t: string) => make(t)),
  };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: h.from } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('clampMatchScore', () => {
  it('limita a 0..100 e arredonda', () => {
    expect(clampMatchScore(150)).toBe(100);
    expect(clampMatchScore(-5)).toBe(0);
    expect(clampMatchScore(72.6)).toBe(73);
    expect(clampMatchScore(Number.NaN)).toBe(0);
  });
});

describe('useCurationMutations', () => {
  beforeEach(() => {
    h.calls.length = 0;
    h.from.mockClear();
    h.setResult({ data: [{ id: 'x' }], error: null });
  });

  it('saveColor faz upsert pelo par data+grupo e limita o score', async () => {
    const { result } = renderHook(() => useCurationMutations(), { wrapper: wrapper() });
    await result.current.saveColor.mutateAsync({
      dateId: 'd1',
      colorGroupId: 'g1',
      isPrimary: true,
      matchScore: 250,
    });
    const up = h.calls.find((c) => c.method === 'upsert');
    expect(up?.table).toBe('commemorative_date_colors');
    expect(up?.args[0]).toEqual({
      commemorative_date_id: 'd1',
      color_group_id: 'g1',
      is_primary: true,
      match_score: 100,
    });
    expect(up?.args[1]).toEqual({ onConflict: 'commemorative_date_id,color_group_id' });
  });

  it('removeColor com RLS negando (0 linhas) falha explicitamente', async () => {
    h.setResult({ data: [], error: null });
    const { result } = renderHook(() => useCurationMutations(), { wrapper: wrapper() });
    await expect(result.current.removeColor.mutateAsync('c1')).rejects.toBeInstanceOf(
      CurationWriteDeniedError,
    );
  });

  it('addExclusion exige motivo e grava excluded_by', async () => {
    const { result } = renderHook(() => useCurationMutations(), { wrapper: wrapper() });
    await expect(
      result.current.addExclusion.mutateAsync({
        dateId: 'd1',
        productId: 'p1',
        reason: '   ',
        userId: 'u1',
      }),
    ).rejects.toThrow(/motivo/i);
    expect(h.from).not.toHaveBeenCalled();

    await result.current.addExclusion.mutateAsync({
      dateId: 'd1',
      productId: 'p1',
      reason: ' Cor fora da campanha ',
      userId: 'u1',
    });
    const ins = h.calls.find((c) => c.method === 'insert');
    expect(ins?.table).toBe('commemorative_date_exclusions');
    expect(ins?.args[0]).toEqual({
      commemorative_date_id: 'd1',
      product_id: 'p1',
      reason: 'Cor fora da campanha',
      excluded_by: 'u1',
    });
  });

  it('removeExclusion apaga pelo id', async () => {
    const { result } = renderHook(() => useCurationMutations(), { wrapper: wrapper() });
    await result.current.removeExclusion.mutateAsync('e1');
    expect(h.calls.find((c) => c.method === 'eq')?.args).toEqual(['id', 'e1']);
  });
});
