import { describe, expect, it, vi } from 'vitest';

const chamadas: Array<[string, ...unknown[]]> = [];

vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => {
    const consulta: Record<string, unknown> = {};
    for (const op of ['select', 'not']) {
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

describe('dbInvoke — exclusão de ids (not_in)', () => {
  it('manda a lista de fora ao servidor', async () => {
    await dbInvoke({
      table: 'suppliers',
      operation: 'select',
      filters: { id: { op: 'not_in', value: ['a', 'b'] } },
    });
    expect(chamadas).toContainEqual(['not', 'id', 'in', '(a,b)']);
  });
});
