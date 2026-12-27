import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCustomKitPersistence } from '../useCustomKitPersistence';
import type { KitState } from '@/lib/kit-builder';

const m = vi.hoisted(() => ({ rpc: vi.fn(), persist: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: m.rpc,
    from: () => ({
      select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
    }),
  },
}));
vi.mock('@/lib/kit-builder/persistence', async (importOriginal) => ({
  ...(await importOriginal()),
  persistCustomKitAtomically: m.persist,
}));

const kit: KitState = {
  name: 'Kit',
  kitType: 'simples',
  box: null,
  items: [],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 0,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 0,
  personalizationPrice: 0,
  totalPrice: 0,
  isValid: false,
  validationErrors: [],
};

function mount() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return { invalidate, ...renderHook(() => useCustomKitPersistence(), { wrapper }) };
}

beforeEach(() => {
  m.rpc.mockReset();
  m.persist.mockReset();
});

describe('salvar e destacar kit', () => {
  it('repetir o salvamento sem resposta reenvia a mesma operação', async () => {
    m.persist.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ id: 'k1' });
    const { result } = mount();
    await act(async () => {
      await result.current.saveKit(kit, 1).catch(() => undefined);
    });
    await act(async () => {
      await result.current.saveKit(kit, 1);
    });
    const [first, second] = m.persist.mock.calls.map((call) => call[0]);
    expect(second.requestId).toBe(first.requestId);
    expect(second.payload).toEqual(first.payload);
    await act(async () => {
      await result.current.saveKit(kit, 1);
    });
    expect(m.persist.mock.calls[2]?.[0].requestId).not.toBe(first.requestId);
  });

  it('destaque que já gravou atualiza a lista mesmo com outro pedido na frente', async () => {
    const pending: Array<(value: { error: { message: string } | null }) => void> = [];
    m.rpc.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
    const { result, invalidate } = mount();
    await act(async () => {
      void result.current.togglePinned('a', true);
      void result.current.togglePinned('b', true);
    });
    await act(async () => pending[0]?.({ error: null }));
    expect(invalidate).toHaveBeenCalled();
  });
});
