import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

import { callQuotesLifecycle } from '../quotesLifecycleCall';

describe('callQuotesLifecycle', () => {
  beforeEach(() => invoke.mockReset());

  it('chama a edge e devolve o dado', async () => {
    invoke.mockResolvedValue({ data: { data: { order_id: 'o1' } }, error: null });
    const r = await callQuotesLifecycle('convert_quote_to_order', { p_quote_id: 'q1' });
    expect(r).toEqual({ data: { order_id: 'o1' }, error: null });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('falha de rede não repete a escrita sozinha', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        name: 'FunctionsFetchError',
        message: 'Failed to send a request to the Edge Function',
      },
    });
    const r = await callQuotesLifecycle('convert_quote_to_order', { p_quote_id: 'q1' });
    expect(r.error?.code).toBe('edge_invoke_failed');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
