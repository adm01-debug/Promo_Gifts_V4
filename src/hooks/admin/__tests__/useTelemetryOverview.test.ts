import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  rpcCalls: [] as unknown[],
  rpcData: null as unknown,
  rpcError: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => {
      mocks.rpcCalls.push({ fn, args });
      return Promise.resolve({ data: mocks.rpcData, error: mocks.rpcError });
    },
  },
}));

const { useTelemetryOverview, parseTelemetryOverview } = await import(
  '@/hooks/admin/useTelemetryOverview'
);

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const PAYLOAD = {
  window_days: 7,
  generated_at: '2026-12-06T08:19:33.673547+00:00',
  total_eventos: 3279,
  por_tipo: [
    {
      event_type: 'performance',
      total: 1643,
      sessoes: 1504,
      last_seen: '2026-12-06T08:18:50.023212+00:00',
    },
    {
      event_type: 'interaction',
      total: 1483,
      sessoes: 0,
      last_seen: '2026-12-06T08:14:34.073647+00:00',
    },
  ],
  erros_top: [],
  lentas_top: [{ name: 'Route: /reposicao', amostras: 5, p95_ms: 532441, media_ms: 172968 }],
  handoffs: [
    { fonte: 'fromCart', total: 24, last_seen: '2026-12-04T21:23:37.849956+00:00' },
    { fonte: 'fromUrlParamsSingle', total: 8, last_seen: '2026-12-04T21:23:54.671937+00:00' },
  ],
};

beforeEach(() => {
  mocks.rpcCalls = [];
  mocks.rpcData = null;
  mocks.rpcError = null;
});

describe('useTelemetryOverview', () => {
  it('chama a RPC com a janela escolhida e entrega os dados medidos', async () => {
    mocks.rpcData = PAYLOAD;
    const { result } = renderHook(() => useTelemetryOverview(7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mocks.rpcCalls).toEqual([
      { fn: 'fn_frontend_telemetry_overview', args: { p_days: 7 } },
    ]);
    expect(result.current.data?.total_eventos).toBe(3279);
    expect(result.current.data?.handoffs).toHaveLength(2);
    expect(result.current.data?.lentas_top[0].p95_ms).toBe(532441);
  });

  it('usa chave de cache por janela', async () => {
    mocks.rpcData = { ...PAYLOAD, window_days: 30 };
    const { result } = renderHook(() => useTelemetryOverview(30), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.rpcCalls).toEqual([
      { fn: 'fn_frontend_telemetry_overview', args: { p_days: 30 } },
    ]);
  });

  it('propaga erro da RPC', async () => {
    mocks.rpcError = { message: 'permission denied for table frontend_telemetry' };
    const { result } = renderHook(() => useTelemetryOverview(7), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe('parseTelemetryOverview', () => {
  it('rejeita payload que não é objeto', () => {
    expect(parseTelemetryOverview(null)).toBeNull();
    expect(parseTelemetryOverview('erro')).toBeNull();
    expect(parseTelemetryOverview([1, 2])).toBeNull();
  });

  it('zera campos ausentes em vez de quebrar a tela', () => {
    const out = parseTelemetryOverview({ window_days: 7 });
    expect(out).not.toBeNull();
    expect(out?.total_eventos).toBe(0);
    expect(out?.por_tipo).toEqual([]);
    expect(out?.erros_top).toEqual([]);
    expect(out?.lentas_top).toEqual([]);
    expect(out?.handoffs).toEqual([]);
  });

  it('descarta itens inválidos dentro das listas', () => {
    const out = parseTelemetryOverview({
      lentas_top: [{ name: 'Route: /login', amostras: 384, p95_ms: 7707, media_ms: null }, 'lixo'],
      handoffs: [null, { fonte: 'fromCart', total: 24, last_seen: null }],
    });
    expect(out?.lentas_top).toEqual([
      { name: 'Route: /login', amostras: 384, p95_ms: 7707, media_ms: null },
    ]);
    expect(out?.handoffs).toEqual([{ fonte: 'fromCart', total: 24, last_seen: null }]);
  });
});
