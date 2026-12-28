import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbInvoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));

import { createProductBatchLoader } from '../productBatchLoader';

type Row = { product_id: string; n: number };

describe('createProductBatchLoader', () => {
  beforeEach(() => vi.clearAllMocks());

  it('junta pedidos simultâneos em uma consulta e devolve a cada um só as suas linhas', async () => {
    dbInvoke.mockResolvedValue({
      records: [
        { product_id: 'a', n: 1 },
        { product_id: 'b', n: 2 },
        { product_id: 'a', n: 3 },
      ],
    });
    const load = createProductBatchLoader<Row>('mv_x', 50);
    const [a, b, c, a2] = await Promise.all([load('a'), load('b'), load('c'), load('a')]);
    expect(dbInvoke).toHaveBeenCalledTimes(1);
    expect(dbInvoke.mock.calls[0][0]).toMatchObject({
      filters: { product_id: ['a', 'b', 'c'] },
      limit: 150,
    });
    expect(a.map((r) => r.n)).toEqual([1, 3]);
    expect(b.map((r) => r.n)).toEqual([2]);
    expect(c).toEqual([]);
    expect(a2).toEqual(a);
  });

  it('divide em lotes para não passar do teto de linhas da resposta', async () => {
    dbInvoke.mockResolvedValue({ records: [] });
    const load = createProductBatchLoader<Row>('mv_x', 50);
    await Promise.all(Array.from({ length: 45 }, (_, i) => load(`p${i}`)));
    expect(dbInvoke).toHaveBeenCalledTimes(3);
    expect(Math.max(...dbInvoke.mock.calls.map(([q]) => q.limit))).toBeLessThanOrEqual(1000);
  });

  it('propaga a falha a todos os pedidos do lote e volta a funcionar no seguinte', async () => {
    dbInvoke.mockRejectedValueOnce(new Error('has not been populated'));
    const load = createProductBatchLoader<Row>('mv_x', 1);
    const results = await Promise.allSettled([load('a'), load('b')]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    dbInvoke.mockResolvedValueOnce({ records: [{ product_id: 'a', n: 9 }] });
    await expect(load('a')).resolves.toHaveLength(1);
  });
});
