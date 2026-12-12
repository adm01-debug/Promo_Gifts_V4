import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  table: { data: [] as unknown[], error: null as unknown },
  calls: [] as Array<[string, unknown[]]>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...a: unknown[]) => h.rpc(...a),
    from: (table: string) => {
      const proxy: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'limit']) {
        proxy[m] = (...a: unknown[]) => {
          h.calls.push([`${table}.${m}`, a]);
          return proxy;
        };
      }
      proxy.then = (resolve: (r: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(h.table).then(resolve, reject);
      return proxy;
    },
  },
}));

import {
  labelForMappingSupplier,
  useMappingSuppliers,
  useSupplierPropertyMappings,
} from '../useSupplierPropertyMappings';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
});

describe('useSupplierPropertyMappings', () => {
  it('não consulta enquanto não há fornecedor escolhido', () => {
    const { result } = renderHook(() => useSupplierPropertyMappings(null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('chama fn_get_supplier_mappings com o código do fornecedor', async () => {
    const rows = [
      {
        id: '1',
        raw_pattern: '%inox%',
        property_code: 'MAT_INOX',
        property_name: 'Inox',
        category: 'material',
        priority: 10,
        is_thermal: false,
      },
    ];
    h.rpc.mockResolvedValue({ data: rows, error: null });
    const { result } = renderHook(() => useSupplierPropertyMappings('spot'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.rpc).toHaveBeenCalledWith('fn_get_supplier_mappings', { p_supplier_code: 'spot' });
    expect(result.current.data).toEqual(rows);
  });

  it('propaga erro da RPC', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useSupplierPropertyMappings('xbz'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('boom');
  });
});

describe('useMappingSuppliers', () => {
  it('devolve os supplier_code distintos das regras ativas, ordenados e rotulados', async () => {
    h.table = {
      data: [
        { supplier_code: 'xbz' },
        { supplier_code: 'spot' },
        { supplier_code: 'xbz' },
        { supplier_code: 'novo' },
      ],
      error: null,
    };
    const { result } = renderHook(() => useMappingSuppliers(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([
      { code: 'novo', label: 'NOVO' },
      { code: 'spot', label: 'SPOT / Stricker' },
      { code: 'xbz', label: 'XBZ' },
    ]);
    expect(h.calls.find(([n]) => n === 'supplier_property_mappings.eq')?.[1]).toEqual([
      'active',
      true,
    ]);
  });

  it('rótulo de código desconhecido vira maiúsculas', () => {
    expect(labelForMappingSupplier('88brindes')).toBe('88 Brindes');
    expect(labelForMappingSupplier('abc')).toBe('ABC');
  });
});
