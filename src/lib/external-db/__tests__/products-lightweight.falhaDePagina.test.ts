import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbInvoke = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke }));

import { fetchPromobrindProductsLightweight } from '../products-lightweight';

const page = (offset: number) => ({
  records: Array.from({ length: 500 }, (_, i) => ({ id: `p${offset + i}` })),
  count: null,
});

describe('fetchPromobrindProductsLightweight', () => {
  beforeEach(() => {
    dbInvoke.mockReset();
  });

  it('falha numa página posterior vira erro, não uma lista pela metade', async () => {
    dbInvoke.mockImplementation(async (q: { offset: number }) => {
      if (q.offset >= 2000) throw new Error('timeout');
      return page(q.offset);
    });

    await expect(fetchPromobrindProductsLightweight()).rejects.toThrow('timeout');
  });
});
