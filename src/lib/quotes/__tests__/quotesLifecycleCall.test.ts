import { beforeEach, describe, expect, it, vi } from 'vitest';
<<<<<<< HEAD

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
=======
import { callQuotesLifecycle } from '@/lib/quotes/quotesLifecycleCall';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

describe('callQuotesLifecycle', () => {
  beforeEach(() => invoke.mockReset());
  const chamar = () => callQuotesLifecycle('create_quote_approval_link', { _quote_id: 'q1' });

  it('devolve o retorno do banco', async () => {
    invoke.mockResolvedValue({ data: { data: [{ token: 't' }], error: null }, error: null });
    expect(await chamar()).toEqual({ data: [{ token: 't' }], error: null });
  });

  it('recusa do banco vira erro com código e mensagem', async () => {
    invoke.mockResolvedValue({
      data: { data: null, error: { code: '42501', message: 'not_allowed' } },
      error: null,
    });
    expect(await chamar()).toEqual({
      data: null,
      error: { code: '42501', message: 'not_allowed' },
    });
  });

  it('falha de rede e resposta fora do formato viram erro', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('offline') });
    expect((await chamar()).error?.code).toBe('edge_invoke_failed');
    invoke.mockResolvedValue({ data: null, error: null });
    expect((await chamar()).error?.code).toBe('invalid_response');
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
  });
});
