import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: rpc }));

import {
  BACKFILL_BATCH_SIZE,
  callBackfillBatch,
  parseBackfillBatch,
  useBackfillAttributes,
} from '../useBackfillAttributes';

function batch(processed: number, updated: number, nextCursor: string | null, dryRun = false) {
  return {
    data: {
      processed,
      updated,
      dry_run: dryRun,
      sample: [{ name: 'Garrafa 500 ml azul', colors: ['Azul'], capacity_ml: 500, weight_g: null }],
      next_cursor: nextCursor,
    },
    error: null,
  };
}

function wrapperWith(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

beforeEach(() => rpc.mockReset());

describe('parseBackfillBatch', () => {
  it('lê processados, atualizáveis, amostra e cursor', () => {
    const parsed = parseBackfillBatch(batch(100, 12, 'abc', true).data);
    expect(parsed).toMatchObject({ processed: 100, updated: 12, dryRun: true, nextCursor: 'abc' });
    expect(parsed.sample[0]).toEqual({
      name: 'Garrafa 500 ml azul',
      colors: ['Azul'],
      capacity_ml: 500,
      weight_g: null,
    });
  });

  it('cursor null quando a fila acabou', () => {
    expect(parseBackfillBatch(batch(3, 3, null).data).nextCursor).toBeNull();
  });

  it('recusa resposta fora da forma', () => {
    expect(() => parseBackfillBatch({ foo: 1 })).toThrow(/inesperada/);
    expect(() => parseBackfillBatch(null)).toThrow(/inesperada/);
  });
});

describe('callBackfillBatch', () => {
  it('envia lote, dry-run e cursor à RPC', async () => {
    rpc.mockResolvedValue(batch(1, 1, null, true));
    await callBackfillBatch({ dryRun: true, afterId: 'u1' });
    expect(rpc).toHaveBeenCalledWith('fn_backfill_product_attributes_safe', {
      p_batch_size: BACKFILL_BATCH_SIZE,
      p_dry_run: true,
      p_after_id: 'u1',
    });
  });

  it('propaga erro de RLS/permissão (42501)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'forbidden: requires admin role' } });
    await expect(callBackfillBatch({ dryRun: false, afterId: null })).rejects.toThrow(/forbidden/);
  });
});

describe('useBackfillAttributes', () => {
  it('simular chama a RPC em dry-run, sem cursor', async () => {
    rpc.mockResolvedValue(batch(100, 40, 'c1', true));
    const client = new QueryClient();
    const { result } = renderHook(() => useBackfillAttributes(), { wrapper: wrapperWith(client) });
    await act(async () => {
      await result.current.simulate.mutateAsync();
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_dry_run: true, p_after_id: null });
    await waitFor(() => expect(result.current.simulate.data?.updated).toBe(40));
  });

  it('aplicar percorre os lotes pelo cursor, soma o progresso e invalida a qualidade', async () => {
    rpc
      .mockResolvedValueOnce(batch(100, 30, 'c1'))
      .mockResolvedValueOnce(batch(100, 20, 'c2'))
      .mockResolvedValueOnce(batch(40, 5, null));
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useBackfillAttributes(), { wrapper: wrapperWith(client) });

    let run: Awaited<ReturnType<typeof result.current.apply.mutateAsync>> | undefined;
    await act(async () => {
      run = await result.current.apply.mutateAsync();
    });

    expect(rpc.mock.calls.map((c) => c[1].p_after_id)).toEqual([null, 'c1', 'c2']);
    expect(rpc.mock.calls.every((c) => c[1].p_dry_run === false)).toBe(true);
    expect(run).toMatchObject({ batches: 3, processed: 240, updated: 55, reason: 'completed' });
    await waitFor(() => expect(result.current.progress.updated).toBe(55));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['catalog-quality'] });
  });

  it('para quando a pessoa clica em Parar', async () => {
    const client = new QueryClient();
    const { result } = renderHook(() => useBackfillAttributes(), { wrapper: wrapperWith(client) });
    rpc.mockImplementation(() => {
      result.current.stop();
      return Promise.resolve(batch(100, 10, 'next'));
    });
    let run: Awaited<ReturnType<typeof result.current.apply.mutateAsync>> | undefined;
    await act(async () => {
      run = await result.current.apply.mutateAsync();
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(run?.reason).toBe('stopped');
  });

  it('erro de permissão no meio vira erro da mutação e ainda invalida a qualidade', async () => {
    rpc
      .mockResolvedValueOnce(batch(100, 10, 'c1'))
      .mockResolvedValueOnce({ data: null, error: { message: 'forbidden: requires admin role' } });
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => useBackfillAttributes(), { wrapper: wrapperWith(client) });
    await act(async () => {
      await expect(result.current.apply.mutateAsync()).rejects.toThrow(/forbidden/);
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['catalog-quality'] });
  });
});
