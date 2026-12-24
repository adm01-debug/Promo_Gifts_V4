import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  alertRows: [] as unknown[],
  alertError: null as unknown,
  supplierRows: [] as unknown[],
  updateCalls: [] as unknown[],
  updateError: null as unknown,
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/integrations/supabase/client', () => {
  const alertsChain = () => {
    const chain: Record<string, unknown> = {};
    const self = () => chain;
    chain.select = self;
    chain.eq = self;
    chain.order = self;
    chain.limit = () => Promise.resolve({ data: mocks.alertRows, error: mocks.alertError });
    return chain;
  };
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'product_qa_image_alerts') {
          return {
            ...alertsChain(),
            update: (patch: unknown) => ({
              eq: (_col: string, id: string) => {
                mocks.updateCalls.push({ patch, id });
                return Promise.resolve({ error: mocks.updateError });
              },
            }),
          };
        }
        if (table === 'v_suppliers_public') {
          return {
            select: () => ({
              in: (_col: string, ids: string[]) => {
                mocks.updateCalls.push({ supplierIds: ids });
                return Promise.resolve({ data: mocks.supplierRows, error: null });
              },
            }),
          };
        }
        throw new Error(`tabela inesperada: ${table}`);
      },
    },
  };
});

const { useImagelessProducts, useDismissImagelessAlert } =
  await import('@/hooks/products/useImagelessProducts');

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const DIA = 86_400_000;

beforeEach(() => {
  mocks.alertRows = [];
  mocks.alertError = null;
  mocks.supplierRows = [];
  mocks.updateCalls = [];
  mocks.updateError = null;
});

describe('useImagelessProducts', () => {
  it('resolve o nome do fornecedor numa segunda consulta e calcula dias em aberto', async () => {
    mocks.alertRows = [
      {
        id: 'a1',
        product_id: 'p1',
        supplier_id: 's1',
        sku_promo: 'SKU-1',
        product_name: 'Caneca',
        detected_at: new Date(Date.now() - 100 * DIA).toISOString(),
      },
    ];
    mocks.supplierRows = [{ id: 's1', name: 'XBZ Brindes' }];

    const { result } = renderHook(() => useImagelessProducts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const alerta = result.current.data?.alerts[0];
    expect(alerta?.supplierName).toBe('XBZ Brindes');
    expect(alerta?.daysOpen).toBe(100);
    expect(mocks.updateCalls).toEqual([{ supplierIds: ['s1'] }]);
  });

  it('conta abertos, mais de 90 dias e o mais antigo', async () => {
    mocks.alertRows = [
      {
        id: 'a1',
        product_id: 'p1',
        supplier_id: 's1',
        sku_promo: 'A',
        product_name: 'A',
        detected_at: new Date(Date.now() - 120 * DIA).toISOString(),
      },
      {
        id: 'a2',
        product_id: 'p2',
        supplier_id: 's1',
        sku_promo: 'B',
        product_name: 'B',
        detected_at: new Date(Date.now() - 10 * DIA).toISOString(),
      },
    ];
    mocks.supplierRows = [{ id: 's1', name: 'XBZ Brindes' }];

    const { result } = renderHook(() => useImagelessProducts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.openTotal).toBe(2);
    expect(result.current.data?.over90Days).toBe(1);
    expect(result.current.data?.oldestDays).toBe(120);
    expect(result.current.data?.bySupplier).toEqual([{ name: 'XBZ Brindes', count: 2 }]);
  });

  it('agrupa alerta sem fornecedor sob "Sem fornecedor" e nao consulta v_suppliers_public', async () => {
    mocks.alertRows = [
      {
        id: 'a1',
        product_id: 'p1',
        supplier_id: null,
        sku_promo: null,
        product_name: null,
        detected_at: new Date().toISOString(),
      },
    ];

    const { result } = renderHook(() => useImagelessProducts(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.bySupplier).toEqual([{ name: 'Sem fornecedor', count: 1 }]);
    expect(mocks.updateCalls).toEqual([]);
  });

  it('propaga erro do PostgREST', async () => {
    mocks.alertError = { message: 'permission denied' };
    const { result } = renderHook(() => useImagelessProducts(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('useDismissImagelessAlert', () => {
  it('marca resolvido com notas e data', async () => {
    const { result } = renderHook(() => useDismissImagelessAlert(), { wrapper });
    result.current.mutate({ alertId: 'a9', notes: 'produto de brinde interno' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const call = mocks.updateCalls[0] as { patch: Record<string, unknown>; id: string };
    expect(call.id).toBe('a9');
    expect(call.patch.is_resolved).toBe(true);
    expect(call.patch.resolution_notes).toBe('produto de brinde interno');
    expect(typeof call.patch.resolved_at).toBe('string');
  });
});
