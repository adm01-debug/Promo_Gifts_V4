/**
 * Contrato de `fn_video_queue_stats`: mapeamento da linha única e chamada da RPC com o fornecedor.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: unknown) => opts,
}));

import {
  DEFAULT_VIDEO_QUEUE_SUPPLIER,
  fetchVideoQueueStats,
  mapVideoQueueStats,
  useVideoQueueStats,
} from '../useVideoQueueStats';

beforeEach(() => {
  rpcMock.mockReset();
});

describe('mapVideoQueueStats', () => {
  it('mapeia a linha única da RPC', () => {
    expect(
      mapVideoQueueStats([
        {
          total: 410,
          pending: 5,
          downloading: 2,
          uploading: 1,
          done: 3,
          linked: 390,
          error_count: 9,
          products_linked: 298,
        },
      ]),
    ).toEqual({
      total: 410,
      pending: 5,
      downloading: 2,
      uploading: 1,
      done: 3,
      linked: 390,
      errorCount: 9,
      productsLinked: 298,
    });
  });

  it('sem linha ou com nulos vira fila vazia (zeros)', () => {
    const vazio = {
      total: 0,
      pending: 0,
      downloading: 0,
      uploading: 0,
      done: 0,
      linked: 0,
      errorCount: 0,
      productsLinked: 0,
    };
    expect(mapVideoQueueStats([])).toEqual(vazio);
    expect(mapVideoQueueStats(null)).toEqual(vazio);
  });

  it('aceita bigint em string', () => {
    const r = mapVideoQueueStats([{ total: '12' as unknown as number } as never]);
    expect(r.total).toBe(12);
  });
});

describe('fetchVideoQueueStats / useVideoQueueStats', () => {
  it('chama a RPC com p_supplier', async () => {
    rpcMock.mockResolvedValue({ data: [{ total: 1 }], error: null });
    const r = await fetchVideoQueueStats('asia');
    expect(rpcMock).toHaveBeenCalledWith('fn_video_queue_stats', { p_supplier: 'asia' });
    expect(r.total).toBe(1);
  });

  it('propaga o erro da RPC', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('boom') });
    await expect(fetchVideoQueueStats('SPOT')).rejects.toThrow('boom');
  });

  it('usa SPOT por padrão, chave por fornecedor e refetch de 60s', () => {
    const opts = useVideoQueueStats() as unknown as {
      queryKey: unknown[];
      refetchInterval: number;
    };
    expect(DEFAULT_VIDEO_QUEUE_SUPPLIER).toBe('SPOT');
    expect(opts.queryKey).toEqual(['video-queue-stats', 'SPOT']);
    expect(opts.refetchInterval).toBe(60_000);
  });
});
