import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const rpc = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...a: unknown[]) => rpc(...a),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ rolesLoaded: true, isAdmin: true }),
}));

import { canRequeue, useRequeueWebhookOutbox, useWebhookOutbox } from '../useWebhookOutbox';
import {
  idadeEmDias,
  isSpotCustomizationStale,
  useSpotCustomizationStatus,
} from '../useSpotCustomizationStatus';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => rpc.mockReset());

describe('useWebhookOutbox', () => {
  it('chama a RPC admin com o filtro de status e normaliza o retorno', async () => {
    rpc.mockResolvedValue({
      data: { counts: { dead_letter: 2 }, items: [{ id: 'a', status: 'dead_letter' }] },
      error: null,
    });
    const { result } = renderHook(() => useWebhookOutbox('dead_letter'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('fn_admin_webhook_outbox_overview', {
      _status: 'dead_letter',
      _limit: 50,
    });
    expect(result.current.data?.counts.dead_letter).toBe(2);
    expect(result.current.data?.oldest_pending_at).toBeNull();
  });

  it('fila vazia devolve listas vazias; "all" não filtra', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useWebhookOutbox('all'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc.mock.calls[0][1]._status).toBeNull();
    expect(result.current.data?.items).toEqual([]);
  });

  it('propaga erro (ex.: sem permissão)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'insufficient_privilege' } });
    const { result } = renderHook(() => useWebhookOutbox('all'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('só dead_letter/failed reenfileiram', () => {
    expect(canRequeue('dead_letter')).toBe(true);
    expect(canRequeue('failed')).toBe(true);
    expect(canRequeue('pending')).toBe(false);
    expect(canRequeue('sent')).toBe(false);
  });
});

describe('useRequeueWebhookOutbox', () => {
  it('reenfileira por id e devolve true quando a RPC aceita', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const { result } = renderHook(() => useRequeueWebhookOutbox(), { wrapper });
    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.mutateAsync('evt-1');
    });
    expect(ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('fn_admin_webhook_outbox_requeue', { _id: 'evt-1' });
  });
});

describe('useSpotCustomizationStatus', () => {
  it('normaliza o retorno e marca frescor', async () => {
    rpc.mockResolvedValue({
      data: { raw_by_status: { processed: 300 }, raw_age_days: 169, prices_count: 10 },
      error: null,
    });
    const { result } = renderHook(() => useSpotCustomizationStatus(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.raw_by_status.processed).toBe(300);
    expect(result.current.data?.options_raw_count).toBe(0);
    expect(isSpotCustomizationStale(result.current.data!)).toBe(true);
  });

  it('frescor: 14 dias ainda é fresco, 15 não, nulo é parado', () => {
    expect(isSpotCustomizationStale({ raw_age_days: 14 })).toBe(false);
    expect(isSpotCustomizationStale({ raw_age_days: 15 })).toBe(true);
    expect(isSpotCustomizationStale({ raw_age_days: null })).toBe(true);
  });

  it('gold parado marca stale mesmo com o bronze em dia', () => {
    // Foi exatamente o estado de junho a dezembro/2026: bronze chegando e a
    // promoção para product_customization_prices parada. Antes desta correção
    // o card ficava verde e o preço de gravação cotado era de seis meses atrás.
    const diasAtras = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
    expect(isSpotCustomizationStale({ raw_age_days: 0, prices_last_updated_at: diasAtras(1) })).toBe(false);
    expect(isSpotCustomizationStale({ raw_age_days: 0, prices_last_updated_at: diasAtras(15) })).toBe(true);
    expect(isSpotCustomizationStale({ raw_age_days: 0, prices_last_updated_at: null })).toBe(true);
    // Chamada sem o campo (compat) mantém a semântica antiga.
    expect(isSpotCustomizationStale({ raw_age_days: 0 })).toBe(false);
  });

  it('idadeEmDias devolve null para data ausente ou inválida', () => {
    expect(idadeEmDias(null)).toBeNull();
    expect(idadeEmDias(undefined)).toBeNull();
    expect(idadeEmDias('nao-e-data')).toBeNull();
    expect(idadeEmDias(new Date(Date.now() - 3 * 86_400_000).toISOString())).toBe(3);
  });
});
