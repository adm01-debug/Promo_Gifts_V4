import { beforeEach, describe, expect, it, vi } from 'vitest';

const chamadas: Array<[string, ...unknown[]]> = [];

vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => {
    const consulta: Record<string, unknown> = {};
    for (const op of ['select', 'eq', 'gte', 'lte', 'order', 'range']) {
      consulta[op] = (...args: unknown[]) => {
        chamadas.push([op, ...args]);
        return consulta;
      };
    }
    consulta.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null, count: 0 }).then(ok);
    return consulta;
  },
}));

import { dbInvoke } from './postgrest';

async function faixa(value: unknown) {
  await dbInvoke({
    table: 'suppliers',
    operation: 'select',
    filters: { minimo: { op: 'between', value } },
  });
  return chamadas.filter(([op]) => op === 'gte' || op === 'lte');
}

describe('dbInvoke — faixa de valores (between)', () => {
  beforeEach(() => {
    chamadas.length = 0;
  });

  it('manda piso e teto ao servidor', async () => {
    expect(await faixa([10, 50])).toEqual([
      ['gte', 'minimo', 10],
      ['lte', 'minimo', 50],
    ]);
  });

  it('limite ausente não vira filtro', async () => {
    expect(await faixa([null, 50])).toEqual([['lte', 'minimo', 50]]);
    chamadas.length = 0;
    expect(await faixa([10, null])).toEqual([['gte', 'minimo', 10]]);
  });
});
