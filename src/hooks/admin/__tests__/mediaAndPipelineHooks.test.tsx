/**
 * Hooks de observabilidade ligados em /admin/status: qualidade de imagem, saúde de vídeo,
 * tendência de cobertura (qa_image_coverage_log) e as RPCs dev-only do pipeline.
 */
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  untypedRpc: vi.fn(),
  tableResult: { data: [] as unknown[], error: null as unknown },
  calls: [] as Array<[string, unknown[]]>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => h.rpc(...args),
    from: (table: string) => {
      const proxy: Record<string, unknown> = {};
      for (const m of ['select', 'gte', 'order', 'limit']) {
        proxy[m] = (...a: unknown[]) => {
          h.calls.push([`${table}.${m}`, a]);
          return proxy;
        };
      }
      proxy.then = (resolve: (r: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(h.tableResult).then(resolve, reject);
      return proxy;
    },
  },
}));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => h.untypedRpc(...args),
}));

import { useImageCoverageTrend } from '../useImageCoverageTrend';
import { useImageQualityReport } from '../useImageQualityReport';
import { usePipelineHealthHistory } from '../usePipelineHealthHistory';
import { usePipelineKnownIssues } from '../usePipelineKnownIssues';
import { useVideoHealth } from '../useVideoHealth';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.tableResult = { data: [], error: null };
});

describe('useImageQualityReport', () => {
  it('chama check_image_quality_report e devolve as linhas', async () => {
    const rows = [{ check_name: 'x', status: '✅ OK', details: '0 imagens' }];
    h.rpc.mockResolvedValue({ data: rows, error: null });
    const { result } = renderHook(() => useImageQualityReport(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.rpc).toHaveBeenCalledWith('check_image_quality_report');
    expect(result.current.data).toEqual(rows);
  });

  it('propaga o erro da RPC', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useImageQualityReport(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('boom');
  });
});

describe('useVideoHealth', () => {
  it('agrupa as métricas por categoria', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { categoria: 'CLOUDFLARE', metrica: 'Vídeos com erro', valor: '2', status: '❌' },
        { categoria: 'GERAL', metrica: 'Total', valor: '9', status: '📊' },
      ],
      error: null,
    });
    const { result } = renderHook(() => useVideoHealth(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.rpc).toHaveBeenCalledWith('check_video_health');
    expect(result.current.data?.map((g) => [g.categoria, g.worst])).toEqual([
      ['GERAL', 'info'],
      ['CLOUDFLARE', 'problem'],
    ]);
  });
});

describe('useImageCoverageTrend', () => {
  it('lê qa_image_coverage_log dos últimos 30 dias em ordem crescente e agrega por dia', async () => {
    h.tableResult = {
      data: [
        { ran_at: '2026-12-01T10:00:00Z', critico_count: 10, sem_normalizacao_count: 5 },
        { ran_at: '2026-12-01T22:00:00Z', critico_count: 8, sem_normalizacao_count: 4 },
      ],
      error: null,
    };
    const { result } = renderHook(() => useImageCoverageTrend(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ day: '2026-12-01', critico: 8, semNormalizacao: 4 }]);
    const names = h.calls.map(([n]) => n);
    expect(names).toEqual([
      'qa_image_coverage_log.select',
      'qa_image_coverage_log.gte',
      'qa_image_coverage_log.order',
      'qa_image_coverage_log.limit',
    ]);
    expect(h.calls[2][1]).toEqual(['ran_at', { ascending: true }]);
    expect(h.calls[3][1]).toEqual([800]);
  });

  it('propaga erro de leitura', async () => {
    h.tableResult = { data: [], error: { message: 'rls' } };
    const { result } = renderHook(() => useImageCoverageTrend(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('rls');
  });
});

describe('usePipelineKnownIssues', () => {
  it('chama fn_dev_pipeline_known_issues e devolve a lista', async () => {
    h.untypedRpc.mockResolvedValue({ data: [{ id: '1', bug_id: 'MG-002' }], error: null });
    const { result } = renderHook(() => usePipelineKnownIssues(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.untypedRpc).toHaveBeenCalledWith('fn_dev_pipeline_known_issues');
    expect(result.current.data).toHaveLength(1);
  });

  it('payload que não é lista vira lista vazia; erro 42501 propaga', async () => {
    h.untypedRpc.mockResolvedValueOnce({ data: null, error: null });
    const ok = renderHook(() => usePipelineKnownIssues(), { wrapper });
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true));
    expect(ok.result.current.data).toEqual([]);

    h.untypedRpc.mockResolvedValue({
      data: null,
      error: { message: 'forbidden: requer papel dev' },
    });
    const bad = renderHook(() => usePipelineKnownIssues(), { wrapper });
    await waitFor(() => expect(bad.result.current.isError).toBe(true));
    expect(bad.result.current.error?.message).toContain('forbidden');
  });
});

describe('usePipelineHealthHistory', () => {
  it('chama fn_dev_pipeline_health_history com p_limit 42 e normaliza as linhas', async () => {
    h.untypedRpc.mockResolvedValue({
      data: [
        {
          checked_at: '2026-12-09T01:00:00Z',
          critical_count: 2,
          warning_count: 1,
          ok_count: 5,
          results: [{ check: 'orphan_variants', status: 'CRITICAL', value: 6, target: 0 }],
        },
      ],
      error: null,
    });
    const { result } = renderHook(() => usePipelineHealthHistory(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.untypedRpc).toHaveBeenCalledWith('fn_dev_pipeline_health_history', { p_limit: 42 });
    expect(result.current.data?.[0].critical_count).toBe(2);
  });
});
