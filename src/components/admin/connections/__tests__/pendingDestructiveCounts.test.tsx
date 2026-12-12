/**
 * Guarda: a mensagem de confirmação das ações destrutivas do Connections Hub
 * precisa contar os mesmos registros que a limpeza real apaga.
 * inbound_webhook_events não tem received_at (a limpeza e a contagem usam created_at)
 * e erro de leitura não pode ser mascarado como "0 registros".
 */
import { describe, it, expect, vi } from 'vitest';

const calls: { table: string; method: string; args: unknown[] }[] = [];

function makeBuilder(
  table: string,
  result: { count: number | null; error: { message: string } | null },
) {
  const builder: Record<string, unknown> = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    lt: vi.fn((...args: unknown[]) => {
      calls.push({ table, method: 'lt', args });
      return builder;
    }),
    then: (onFulfilled: (value: unknown) => unknown) => Promise.resolve(result).then(onFulfilled),
  };
  return builder;
}

const RESULTS: Record<string, { count: number | null; error: { message: string } | null }> = {
  webhook_deliveries: { count: 1, error: null },
  inbound_webhook_events: { count: 42, error: null },
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn((table: string) => makeBuilder(table, RESULTS[table] ?? { count: 0, error: null })),
  },
}));

const { fetchPendingDestructiveCounts } = await import('../pendingDestructiveCounts');

describe('fetchPendingDestructiveCounts', () => {
  it('conta logs inbound antigos por created_at e soma com os outbound', async () => {
    calls.length = 0;
    const counts = await fetchPendingDestructiveCounts();

    const inboundCutoff = calls.find(
      (c) => c.table === 'inbound_webhook_events' && c.method === 'lt',
    );
    expect(inboundCutoff).toBeDefined();
    expect(inboundCutoff?.args[0]).toBe('created_at');
    expect(counts.oldLogs).toBe(1 + 42);
  });

  it('propaga erro de leitura em vez de reportar 0 registros', async () => {
    RESULTS.inbound_webhook_events = { count: null, error: { message: 'column does not exist' } };
    await expect(fetchPendingDestructiveCounts()).rejects.toThrow('column does not exist');
    RESULTS.inbound_webhook_events = { count: 42, error: null };
  });
});
