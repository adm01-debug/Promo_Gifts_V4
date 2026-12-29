import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKitAutoSave } from '../useKitAutoSave';
import type { KitState } from '@/lib/kit-builder';

const persist = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ user: { id: 'u1' } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('@/lib/kit-builder/persistence', async (importOriginal) => ({
  ...(await importOriginal()),
  persistCustomKitAtomically: persist,
}));

const kit: KitState = {
  name: 'Inicial',
  kitType: 'simples',
  box: null,
  items: [
    {
      id: 'p1',
      name: 'Caneta',
      sku: 'PEN',
      imageUrl: null,
      price: 5,
      width: 1,
      height: 1,
      depth: 1,
      volume: 1,
      quantity: 1,
    },
  ],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 1,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 5,
  personalizationPrice: 0,
  totalPrice: 5,
  isValid: false,
  validationErrors: [],
};

describe('useKitAutoSave ao trocar de kit com gravação em andamento', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    persist.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const tick = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

  it('a edição do segundo kit é gravada quando a do primeiro responde', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    persist
      .mockImplementationOnce(() => new Promise((r) => (resolve = r)))
      .mockResolvedValue({ id: 'kb', revision: 8 });
    const { rerender } = renderHook(
      ({ state, id, revision }) => useKitAutoSave(state, 1, id, revision),
      { initialProps: { state: kit, id: 'ka', revision: 1 } },
    );
    rerender({ state: { ...kit, name: 'A editado' }, id: 'ka', revision: 1 });
    await tick();
    rerender({ state: { ...kit, name: 'B aberto' }, id: 'kb', revision: 7 });
    await tick();
    expect(persist).toHaveBeenCalledTimes(1);

    await act(async () => resolve({ id: 'ka', revision: 2 }));


    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist.mock.calls[1]?.[0]).toMatchObject({ kitId: 'kb', expectedRevision: 7 });
  });
});
