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

describe('useKitAutoSave ao reconectar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    persist.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const goOnline = () =>
    act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(0);
    });

  it('grava o rascunho que falhou sem precisar de nova edição', async () => {
    persist.mockRejectedValueOnce(Error('offline')).mockResolvedValue({ id: 'k1', revision: 2 });
    const { result, rerender } = renderHook(({ state }) => useKitAutoSave(state, 1, 'k1', 1), {
      initialProps: { state: kit },
    });
    rerender({ state: { ...kit, name: 'Sem rede' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(result.current.autoSaveError).toBeTruthy();

    await goOnline();

    expect(persist).toHaveBeenCalledTimes(2);
    expect(result.current.autoSaveError).toBeNull();
  });

  it('não grava nada quando não há edição pendente', async () => {
    renderHook(() => useKitAutoSave(kit, 1, 'k1', 1));

    await goOnline();

    expect(persist).not.toHaveBeenCalled();
  });
});
