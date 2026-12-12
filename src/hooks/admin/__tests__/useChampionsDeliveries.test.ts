import { describe, it, expect } from 'vitest';
import { summarizeChampionsDeliveries } from '../useChampionsDeliveries';

describe('summarizeChampionsDeliveries', () => {
  it('janela vazia não inventa taxa nem duração', () => {
    expect(summarizeChampionsDeliveries([])).toEqual({
      total: 0,
      delivered: 0,
      failed: 0,
      timeouts: 0,
      pending: 0,
      successRatePct: null,
      avgDurationMs: null,
      maxDurationMs: null,
    });
  });

  it('taxa considera só entregas concluídas (pending fica fora)', () => {
    const s = summarizeChampionsDeliveries([
      { delivery_status: 'delivered', duration_ms: 100 },
      { delivery_status: 'delivered', duration_ms: 300 },
      { delivery_status: 'failed', duration_ms: null },
      { delivery_status: 'timeout', duration_ms: 10000 },
      { delivery_status: 'pending', duration_ms: null },
    ]);
    expect(s.total).toBe(5);
    expect(s.delivered).toBe(2);
    expect(s.failed).toBe(1);
    expect(s.timeouts).toBe(1);
    expect(s.pending).toBe(1);
    expect(s.successRatePct).toBe(50);
    expect(s.avgDurationMs).toBe(3467);
    expect(s.maxDurationMs).toBe(10000);
  });

  it('só pendentes: sem taxa', () => {
    const s = summarizeChampionsDeliveries([{ delivery_status: 'pending', duration_ms: null }]);
    expect(s.successRatePct).toBeNull();
  });
});
