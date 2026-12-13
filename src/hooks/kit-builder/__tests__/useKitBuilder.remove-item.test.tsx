import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

interface ToastAction {
  label: string;
  onClick: () => void;
}

const toastMock = vi.fn();
vi.mock('sonner', () => ({
  toast: Object.assign((...args: unknown[]) => toastMock(...args), {
    warning: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  }),
}));

vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitBuilderQueries: () => ({
    boxes: [],
    items: [],
    isLoadingBoxes: false,
    isLoadingItems: false,
    boxError: null,
    itemError: null,
    refetchBoxes: vi.fn(),
    refetchItems: vi.fn(),
    boxFilters: {},
    setBoxFilters: vi.fn(),
    itemFilters: {},
    setItemFilters: vi.fn(),
    availableBoxes: [],
    allAvailableBoxes: [],
    availableItems: [],
    allAvailableItems: [],
    completeBoxCatalog: [],
    completeItemCatalog: [],
    filteredItems: [],
  }),
}));

import { useKitBuilder } from '../useKitBuilder';
import type { KitItem } from '@/lib/kit-builder';

const LINE_ID = 'prod-1:base';
const item = { id: 'prod-1', name: 'Caneca', price: 10, quantity: 1 } as unknown as KitItem;

const personalization = {
  enabled: true,
  techniqueId: 'tech-1',
  techniqueName: 'Laser',
  estimatedPrice: 3,
  totalPrice: 3,
  pricedQuantity: 1,
};

describe('useKitBuilder.removeItem', () => {
  it('remove a linha e a personalizacao, mas devolve as duas no Desfazer', () => {
    toastMock.mockClear();
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.addItem(item);
    });
    act(() => result.current.setItemPersonalization(LINE_ID, personalization));

    expect(result.current.kitState.items).toHaveLength(1);
    expect(result.current.kitState.personalization.items[LINE_ID]?.techniqueId).toBe('tech-1');

    act(() => result.current.removeItem(LINE_ID));

    expect(result.current.kitState.items).toHaveLength(0);
    expect(result.current.kitState.personalization.items[LINE_ID]).toBeUndefined();
    expect(toastMock).toHaveBeenCalledTimes(1);

    const [, options] = toastMock.mock.calls[0] as [string, { description?: string; action?: ToastAction }];
    expect(options.description).toContain('personalizacao');
    expect(options.action?.label).toBe('Desfazer');

    act(() => options.action?.onClick());

    expect(result.current.kitState.items).toHaveLength(1);
    expect(result.current.kitState.items[0].lineId).toBe(LINE_ID);
    expect(result.current.kitState.personalization.items[LINE_ID]?.techniqueId).toBe('tech-1');
  });
});
