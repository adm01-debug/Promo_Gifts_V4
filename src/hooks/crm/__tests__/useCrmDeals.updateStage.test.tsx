import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const rpcMock = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import {
  crmDealQueryKey,
  crmDealsQueryKey,
  useUpdateCrmDealStage,
} from '@/hooks/crm/useCrmDeals';

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useUpdateCrmDealStage(), { wrapper });
  return { result, invalidateSpy };
}

beforeEach(() => {
  rpcMock.mockReset();
});

describe('useUpdateCrmDealStage', () => {
  it('chama a RPC com o negócio e a etapa e invalida lista e detalhe', async () => {
    rpcMock.mockResolvedValue({
      data: {
        ok: true,
        deal_id: 'deal-1',
        stage: 'won',
        status: 'won',
        stage_source: 'manual',
      },
      error: null,
    });
    const { result, invalidateSpy } = setup();

    const res = await result.current.mutateAsync({ dealId: 'deal-1', stage: 'won' });

    expect(rpcMock).toHaveBeenCalledWith('fn_update_crm_deal_stage', {
      p_deal_id: 'deal-1',
      p_stage: 'won',
    });
    expect(res.stage).toBe('won');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmDealsQueryKey });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmDealQueryKey('deal-1') });
  });

  it('propaga a recusa do banco sem invalidar a tela', async () => {
    rpcMock.mockResolvedValue({
      data: {
        ok: false,
        code: 'SEM_PERMISSAO',
        error: 'Você não tem permissão para mover este negócio.',
      },
      error: null,
    });
    const { result, invalidateSpy } = setup();

    await expect(
      result.current.mutateAsync({ dealId: 'deal-1', stage: 'lost' }),
    ).rejects.toThrow('Você não tem permissão para mover este negócio.');
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('propaga erro de transporte da RPC', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    const { result } = setup();

    await expect(
      result.current.mutateAsync({ dealId: 'deal-1', stage: 'negotiation' }),
    ).rejects.toThrow('Failed to fetch');
  });
});