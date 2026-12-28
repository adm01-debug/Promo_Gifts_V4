/** Janela de tempo, contadores e maiores ofensores da telemetria, no hook real da tela. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatDuration,
  useTelemetryData,
  type TelemetryRow,
} from '@/pages/admin/telemetry/useTelemetryData';

const banco = vi.hoisted(() => ({
  linhas: [] as unknown[],
  filtros: [] as [string, string, unknown][],
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => {
  const consulta: Record<string, unknown> = {
    then: (resolver: (r: unknown) => unknown) => resolver({ data: banco.linhas, error: null }),
  };
  for (const metodo of ['select', 'gte', 'lte', 'eq', 'order', 'limit']) {
    consulta[metodo] = (coluna: string, valor: unknown) => {
      banco.filtros.push([metodo, coluna, valor]);
      return consulta;
    };
  }
  return { supabase: { from: () => consulta } };
});

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    children,
  );

const linha = (duration_ms: number, severity: string, alvo: Partial<TelemetryRow> = {}) => ({
  duration_ms,
  severity,
  table_name: 'products',
  rpc_name: null,
  ...alvo,
});

const janela = () => {
  const valor = (metodo: string) =>
    Date.parse(String([...banco.filtros].reverse().find(([m]) => m === metodo)?.[2]));
  return valor('lte') - valor('gte');
};

describe('formatDuration', () => {
  it.each([
    [0, '0ms'],
    [999, '999ms'],
    [1000, '1.0s'],
    [1050, '1.1s'],
    [9999, '10.0s'],
    [60000, '60.0s'],
  ])('%s ms vira %s', (ms, texto) => expect(formatDuration(ms)).toBe(texto));
});

describe('useTelemetryData', () => {
  beforeEach(() => {
    banco.linhas = [];
    banco.filtros = [];
  });

  it('conta por severidade, tira a média e ordena os ofensores por ocorrências (até 8)', async () => {
    banco.linhas = [
      linha(9000, 'very_slow', { rpc_name: 'fn_pesada' }),
      linha(3000, 'slow'),
      linha(100, 'error'),
      linha(100, 'error'),
      ...Array.from({ length: 9 }, (_, i) => linha(10, 'slow', { table_name: `t${i}` })),
    ];
    const { result } = renderHook(() => useTelemetryData(), { wrapper });
    await waitFor(() => expect(result.current.rows).toHaveLength(13));
    expect(result.current.stats).toEqual({ verySlow: 1, slow: 10, errors: 2, avgDuration: 945 });
    expect(result.current.topOffenders).toHaveLength(8);
    expect(result.current.topOffenders[0]).toEqual({
      name: 'products',
      count: 3,
      totalMs: 3200,
      maxMs: 3000,
    });
  });

  it.each([
    ['1h', 3_600_000],
    ['6h', 21_600_000],
    ['24h', 86_400_000],
    ['7d', 604_800_000],
  ] as const)('janela %s consulta o intervalo certo', async (filtro, ms) => {
    const { result } = renderHook(() => useTelemetryData(), { wrapper });
    act(() => result.current.setTimeFilter(filtro));
    await waitFor(() => expect(janela()).toBe(ms));
  });

  it('período personalizado cobre os dois dias inteiros; sem data cai em 24h', async () => {
    const { result } = renderHook(() => useTelemetryData(), { wrapper });
    act(() => result.current.setTimeFilter('custom'));
    await waitFor(() => expect(janela()).toBe(86_400_000));
    act(() => {
      result.current.setCustomDateFrom(new Date(2025, 0, 1, 15));
      result.current.setCustomDateTo(new Date(2025, 0, 2, 9));
    });
    await waitFor(() => expect(janela()).toBe(2 * 86_400_000 - 1));
  });

  it('o filtro de severidade vai para a consulta', async () => {
    const { result } = renderHook(() => useTelemetryData(), { wrapper });
    act(() => result.current.setSeverityFilter('error'));
    await waitFor(() => expect(banco.filtros).toContainEqual(['eq', 'severity', 'error']));
  });
});
