import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { rpcMock, untypedRpcMock, fromMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  untypedRpcMock: vi.fn(),
  fromMock: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args?: unknown) => rpcMock(name, args),
    from: (table: string) => fromMock(table),
  },
}));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (name: string, args?: unknown) => untypedRpcMock(name, args),
}));

import { useAutomationStats } from '../useAutomationStats';
import { useConnectionHealth } from '../useConnectionHealth';
import { useSpotHealthLog } from '../useSpotHealthLog';
import { useSupplierPipelineHealth } from '../useSupplierPipelineHealth';
import {
  useAddSupplierPropertyMapping,
  useDeactivateSupplierPropertyMapping,
  useSupplierPropertyMappings,
} from '../useSupplierPropertyMappings';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  rpcMock.mockReset();
  untypedRpcMock.mockReset();
  fromMock.mockReset();
});

describe('useAutomationStats', () => {
  it('chama get_automation_stats com o fornecedor e pivota as linhas', async () => {
    rpcMock.mockResolvedValue({
      data: [
        { metric: 'total_products', value: 10 },
        { metric: 'with_category', value: 5 },
      ],
      error: null,
    });
    const { result } = renderHook(() => useAutomationStats('sup-1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpcMock).toHaveBeenCalledWith('get_automation_stats', { p_supplier_id: 'sup-1' });
    expect(result.current.data?.categoryPct).toBe(50);
  });

  it('sem fornecedor chama sem argumento (todos)', async () => {
    rpcMock.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useAutomationStats(''), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpcMock).toHaveBeenCalledWith('get_automation_stats', {});
  });

  it('propaga o erro da RPC', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'falhou' } });
    const { result } = renderHook(() => useAutomationStats(''), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('falhou');
  });
});

describe('useConnectionHealth', () => {
  it('chama fn_dev_ops_connection_health com a janela e normaliza', async () => {
    untypedRpcMock.mockResolvedValue({
      data: { latest_captured_at: '2026-12-09T11:55:00Z', snapshots: [] },
      error: null,
    });
    const { result } = renderHook(() => useConnectionHealth(180), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(untypedRpcMock).toHaveBeenCalledWith('fn_dev_ops_connection_health', { _minutes: 180 });
    expect(result.current.data?.latest_captured_at).toBe('2026-12-09T11:55:00Z');
  });

  it('42501 (sem papel dev) vira erro', async () => {
    untypedRpcMock.mockResolvedValue({
      data: null,
      error: { message: 'forbidden: requer papel dev' },
    });
    const { result } = renderHook(() => useConnectionHealth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useSupplierPipelineHealth', () => {
  it('chama fn_dev_supplier_pipeline_health e normaliza o erro isolado por fornecedor', async () => {
    untypedRpcMock.mockResolvedValue({
      data: { xbz: { error: 'sem XBZ' }, somarcas: { vault: { sm_session_cookie: 'ok' } } },
      error: null,
    });
    const { result } = renderHook(() => useSupplierPipelineHealth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(untypedRpcMock).toHaveBeenCalledWith('fn_dev_supplier_pipeline_health', undefined);
    expect(result.current.data?.xbz.error).toBe('sem XBZ');
    expect(result.current.data?.somarcas.data?.vault.smSessionCookie).toBe(true);
  });
});

describe('useSpotHealthLog', () => {
  it('lê as 30 últimas notas, mais recente primeiro', async () => {
    const limit = vi.fn().mockResolvedValue({
      data: [{ check_at: '2026-12-08T09:11:00Z', health_score_pct: 100 }],
      error: null,
    });
    const order = vi.fn().mockReturnValue({ limit });
    const select = vi.fn().mockReturnValue({ order });
    fromMock.mockReturnValue({ select });
    const { result } = renderHook(() => useSpotHealthLog(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fromMock).toHaveBeenCalledWith('spot_health_log');
    expect(order).toHaveBeenCalledWith('check_at', { ascending: false });
    expect(limit).toHaveBeenCalledWith(30);
    expect(result.current.data).toHaveLength(1);
  });
});

describe('useSupplierPropertyMappings', () => {
  it('não consulta sem fornecedor', () => {
    renderHook(() => useSupplierPropertyMappings(''), { wrapper: wrapper() });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('lista via fn_get_supplier_mappings', async () => {
    rpcMock.mockResolvedValue({
      data: [{ id: 'a', raw_pattern: '%x%', property_code: 'X', priority: 80, is_thermal: false }],
      error: null,
    });
    const { result } = renderHook(() => useSupplierPropertyMappings('asia'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpcMock).toHaveBeenCalledWith('fn_get_supplier_mappings', { p_supplier_code: 'asia' });
    expect(result.current.data?.[0].raw_pattern).toBe('%x%');
  });
});

describe('useAddSupplierPropertyMapping', () => {
  it('chama fn_add_supplier_mapping com os parâmetros do formulário', async () => {
    rpcMock.mockResolvedValue({ data: { success: true }, error: null });
    const { result } = renderHook(() => useAddSupplierPropertyMapping(), { wrapper: wrapper() });
    await result.current.mutateAsync({
      supplier_code: 'asia',
      raw_pattern: '%x%',
      property_code: 'X',
      priority: 70,
      notes: 'obs',
    });
    expect(rpcMock).toHaveBeenCalledWith('fn_add_supplier_mapping', {
      p_supplier_code: 'asia',
      p_raw_pattern: '%x%',
      p_property_code: 'X',
      p_priority: 70,
      p_notes: 'obs',
    });
  });

  it('erro de permissão (RLS) é propagado', async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    });
    const { result } = renderHook(() => useAddSupplierPropertyMapping(), { wrapper: wrapper() });
    await expect(
      result.current.mutateAsync({
        supplier_code: 'asia',
        raw_pattern: '%x%',
        property_code: 'X',
        priority: 70,
      }),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('useDeactivateSupplierPropertyMapping', () => {
  function mockUpdate(result: { data: unknown; error: unknown }) {
    const select = vi.fn().mockResolvedValue(result);
    const eq = vi.fn().mockReturnValue({ select });
    const update = vi.fn().mockReturnValue({ eq });
    fromMock.mockReturnValue({ update });
    return { update, eq };
  }

  it('desativa por UPDATE active=false (nunca DELETE)', async () => {
    const { update, eq } = mockUpdate({ data: [{ id: 'a' }], error: null });
    const { result } = renderHook(() => useDeactivateSupplierPropertyMapping('asia'), {
      wrapper: wrapper(),
    });
    await result.current.mutateAsync('a');
    expect(fromMock).toHaveBeenCalledWith('supplier_property_mappings');
    expect(update).toHaveBeenCalledWith({ active: false });
    expect(eq).toHaveBeenCalledWith('id', 'a');
  });

  it('0 linhas afetadas (RLS) vira erro de permissão', async () => {
    mockUpdate({ data: [], error: null });
    const { result } = renderHook(() => useDeactivateSupplierPropertyMapping('asia'), {
      wrapper: wrapper(),
    });
    await expect(result.current.mutateAsync('a')).rejects.toThrow(/Sem permissão/);
  });
});
