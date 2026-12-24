import { describe, expect, it, vi } from 'vitest';
import { runBatches, type BatchStep } from '../batch-runner';

describe('runBatches', () => {
  it('segue o cursor até a fila acabar', async () => {
    const steps: BatchStep[] = [
      { processed: 100, nextCursor: 'a' },
      { processed: 100, nextCursor: 'b' },
      { processed: 40, nextCursor: null },
    ];
    const fetchBatch = vi.fn((_cursor: string | null) => Promise.resolve(steps.shift()!));
    const result = await runBatches({ fetchBatch });
    expect(result).toEqual({ batches: 3, reason: 'completed' });
    expect(fetchBatch.mock.calls.map((c) => c[0])).toEqual([null, 'a', 'b']);
  });

  it('para quando um lote não processa nada', async () => {
    const fetchBatch = vi.fn(() => Promise.resolve({ processed: 0, nextCursor: 'x' }));
    const result = await runBatches({ fetchBatch });
    expect(result).toEqual({ batches: 1, reason: 'completed' });
  });

  it('não entra em laço quando o cursor não avança', async () => {
    const fetchBatch = vi.fn(() => Promise.resolve({ processed: 5, nextCursor: 'a' }));
    const result = await runBatches({ fetchBatch });
    expect(result.batches).toBe(2);
    expect(result.reason).toBe('completed');
  });

  it('respeita o botão parar entre lotes', async () => {
    let stop = false;
    let counter = 0;
    const fetchBatch = vi.fn(() =>
      Promise.resolve({ processed: 10, nextCursor: `n${(counter += 1)}` }),
    );
    const result = await runBatches({
      fetchBatch,
      shouldStop: () => stop,
      onBatch: (_step, batchNumber) => {
        if (batchNumber === 2) stop = true;
      },
    });
    expect(result).toEqual({ batches: 2, reason: 'stopped' });
  });

  it('aplica o teto de segurança de lotes', async () => {
    let counter = 0;
    const fetchBatch = vi.fn(() =>
      Promise.resolve({ processed: 1, nextCursor: `c${(counter += 1)}` }),
    );
    const result = await runBatches({ fetchBatch, maxBatches: 3 });
    expect(result).toEqual({ batches: 3, reason: 'max-batches' });
  });

  it('propaga o erro do lote', async () => {
    const fetchBatch = vi.fn(() => Promise.reject(new Error('boom')));
    await expect(runBatches({ fetchBatch })).rejects.toThrow('boom');
  });
});
