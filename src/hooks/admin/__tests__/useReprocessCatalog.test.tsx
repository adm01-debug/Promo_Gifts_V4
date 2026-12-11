import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: rpc }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import {
  REPROCESS_MAX_BATCH,
  callReprocessBatch,
  clampBatchSize,
  parseReprocessBatch,
  useReprocessCatalog,
} from '../useReprocessCatalog';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

const automationsRow = (processed: number, nextCursor: string | null) => ({
  data: [
    {
      processed,
      tags_linked: 2,
      properties_linked: 1,
      eco_marked: 1,
      feminine_marked: 0,
      dates_linked: 3,
      next_cursor: nextCursor,
    },
  ],
  error: null,
});

beforeEach(() => rpc.mockReset());

describe('clampBatchSize', () => {
  it('limita ao teto do servidor e ao mínimo de 1', () => {
    expect(clampBatchSize(5000)).toBe(REPROCESS_MAX_BATCH);
    expect(clampBatchSize(0)).toBe(1);
    expect(clampBatchSize(-3)).toBe(1);
    expect(clampBatchSize(Number.NaN)).toBe(100);
    expect(clampBatchSize(250.9)).toBe(250);
  });
});

describe('parseReprocessBatch', () => {
  it('lê a linha única do RETURNS TABLE e o cursor', () => {
    const parsed = parseReprocessBatch('automations', automationsRow(100, 'c1').data);
    expect(parsed.processed).toBe(100);
    expect(parsed.nextCursor).toBe('c1');
    expect(parsed.counters).toMatchObject({ tags_linked: 2, dates_linked: 3 });
  });

  it('guarda products_with_materials à parte para a ação de materiais', () => {
    const parsed = parseReprocessBatch('materials', [
      { processed: 5, materials_linked: 4, products_with_materials: 7000, next_cursor: null },
    ]);
    expect(parsed.counters.products_with_materials).toBe(7000);
    expect(parsed.nextCursor).toBeNull();
  });

  it('conta os erros como produtos vistos para o laço não encerrar lote só de erros', () => {
    const parsed = parseReprocessBatch('products', [
      { processed: 0, classified: 0, materials_linked: 0, prices_calculated: 0, errors: 100, next_cursor: 'c9' },
    ]);
    expect(parsed.processed).toBe(100);
    expect(parsed.counters.processed).toBe(0);
    expect(parsed.counters.errors).toBe(100);
    expect(parsed.nextCursor).toBe('c9');
  });

  it('recusa resposta fora da forma', () => {
    expect(() => parseReprocessBatch('products', [])).toThrow(/inesperada/);
    expect(() => parseReprocessBatch('products', { x: 1 })).toThrow(/inesperada/);
  });
});

describe('callReprocessBatch', () => {
  it('só envia p_force_reclassify na ação de classificar', async () => {
    rpc.mockResolvedValue({
      data: [{ processed: 1, classified: 1, materials_linked: 0, prices_calculated: 1, errors: 0 }],
      error: null,
    });
    await callReprocessBatch(
      { action: 'products', supplierId: 's1', batchSize: 9999, force: true },
      'cur',
    );
    expect(rpc).toHaveBeenLastCalledWith('reprocess_all_products', {
      p_batch_size: 500,
      p_supplier_id: 's1',
      p_after_id: 'cur',
      p_force_reclassify: true,
    });

    rpc.mockResolvedValue(automationsRow(1, null));
    await callReprocessBatch(
      { action: 'automations', supplierId: null, batchSize: 100, force: true },
      null,
    );
    expect(rpc).toHaveBeenLastCalledWith('reprocess_all_automations', {
      p_batch_size: 100,
      p_supplier_id: null,
      p_after_id: null,
    });
  });

  it('propaga erro de permissão', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'forbidden: requires admin role' } });
    await expect(
      callReprocessBatch({ action: 'materials', supplierId: 's1', batchSize: 10, force: false }, null),
    ).rejects.toThrow(/forbidden/);
  });
});

describe('useReprocessCatalog', () => {
  it('roda lote a lote até o cursor acabar e soma os contadores', async () => {
    rpc
      .mockResolvedValueOnce(automationsRow(100, 'c1'))
      .mockResolvedValueOnce(automationsRow(100, 'c2'))
      .mockResolvedValueOnce(automationsRow(30, null));
    const { result } = renderHook(() => useReprocessCatalog(), { wrapper });
    let outcome: Awaited<ReturnType<typeof result.current.run.mutateAsync>> | undefined;
    await act(async () => {
      outcome = await result.current.run.mutateAsync({
        action: 'automations',
        supplierId: null,
        batchSize: 100,
        force: false,
      });
    });
    expect(rpc.mock.calls.map((c) => c[1].p_after_id)).toEqual([null, 'c1', 'c2']);
    expect(outcome).toMatchObject({ batches: 3, reason: 'completed' });
    expect(outcome?.totals).toMatchObject({ processed: 230, tags_linked: 6, dates_linked: 9 });
    await waitFor(() => expect(result.current.progress.totals.processed).toBe(230));
  });

  it('fila vazia: um lote com processed 0 encerra', async () => {
    rpc.mockResolvedValueOnce(automationsRow(0, null));
    const { result } = renderHook(() => useReprocessCatalog(), { wrapper });
    await act(async () => {
      await result.current.run.mutateAsync({
        action: 'automations',
        supplierId: null,
        batchSize: 100,
        force: false,
      });
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(result.current.run.data?.totals.processed).toBe(0);
  });

  it('erro no meio vira erro da mutação', async () => {
    rpc
      .mockResolvedValueOnce(automationsRow(100, 'c1'))
      .mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useReprocessCatalog(), { wrapper });
    await act(async () => {
      await expect(
        result.current.run.mutateAsync({
          action: 'automations',
          supplierId: null,
          batchSize: 100,
          force: false,
        }),
      ).rejects.toThrow('boom');
    });
  });
});
