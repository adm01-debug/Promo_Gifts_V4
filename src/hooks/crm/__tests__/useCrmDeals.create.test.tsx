import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const rpcMock = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => rpcMock(...args),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { crmDealsQueryKey, useCreateCrmDeal } from '@/hooks/crm/useCrmDeals';

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCreateCrmDeal(), { wrapper });
  return { result, invalidateSpy };
}

beforeEach(() => {
  rpcMock.mockReset();
});

describe('useCreateCrmDeal', () => {
  it('cria negócio sem orçamento enviando todos os parâmetros da RPC', async () => {
    rpcMock.mockResolvedValue({
      data: { ok: true, deal_id: 'deal-9', deal_number: 42, stage: 'new' },
      error: null,
    });
    const { result, invalidateSpy } = setup();

    const res = await result.current.mutateAsync({
      title: 'Prospecção padaria',
      clientName: 'Maria',
      clientCompany: 'Padaria Pão Bom',
      clientEmail: 'maria@paobom.com',
      clientPhone: '11999990000',
      amount: 1500,
      stage: 'negotiation',
    });

    expect(rpcMock).toHaveBeenCalledWith('fn_create_crm_deal', {
      p_title: 'Prospecção padaria',
      p_client_id: null,
      p_client_name: 'Maria',
      p_client_company: 'Padaria Pão Bom',
      p_client_email: 'maria@paobom.com',
      p_client_phone: '11999990000',
      p_amount: 1500,
      p_stage: 'negotiation',
      p_seller_id: null,
      p_organization_id: null,
    });
    expect(res.deal_id).toBe('deal-9');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: crmDealsQueryKey });
  });

  it('usa os padrões quando só o título é informado', async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, deal_id: 'deal-10' }, error: null });
    const { result } = setup();

    await result.current.mutateAsync({ title: 'Indicação' });

    expect(rpcMock).toHaveBeenCalledWith('fn_create_crm_deal', {
      p_title: 'Indicação',
      p_client_id: null,
      p_client_name: null,
      p_client_company: null,
      p_client_email: null,
      p_client_phone: null,
      p_amount: 0,
      p_stage: 'new',
      p_seller_id: null,
      p_organization_id: null,
    });
  });

  it('propaga a recusa do banco sem invalidar a lista', async () => {
    rpcMock.mockResolvedValue({
      data: { ok: false, code: 'TITULO_OBRIGATORIO', error: 'Informe o título do negócio.' },
      error: null,
    });
    const { result, invalidateSpy } = setup();

    await expect(result.current.mutateAsync({ title: '  ' })).rejects.toThrow(
      'Informe o título do negócio.',
    );
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('propaga erro de transporte', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    const { result } = setup();

    await expect(result.current.mutateAsync({ title: 'X' })).rejects.toThrow('Failed to fetch');
  });

  it('rejeita resposta fora do formato esperado', async () => {
    rpcMock.mockResolvedValue({ data: 'lixo', error: null });
    const { result } = setup();

    await expect(result.current.mutateAsync({ title: 'X' })).rejects.toThrow(
      'Resposta inesperada ao criar o negócio.',
    );
  });
});