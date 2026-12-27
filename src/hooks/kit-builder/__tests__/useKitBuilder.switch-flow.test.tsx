import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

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
import type { KitBox, KitItem } from '@/lib/kit-builder';

const box: KitBox = {
  id: 'box-a',
  name: 'Caixa A',
  sku: 'CX-A',
  imageUrl: null,
  price: 10,
  internalWidth: 30,
  internalHeight: 30,
  internalDepth: 30,
  internalVolume: 27_000,
};
const item: KitItem = {
  id: 'item-a',
  name: 'Caneca',
  sku: 'CAN',
  imageUrl: null,
  price: 20,
  width: 5,
  height: 5,
  depth: 5,
  volume: 125,
  quantity: 1,
};

describe('useKitBuilder.switchFlow', () => {
  it('troca a ordem das etapas e mantém caixa e itens', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(box));
    act(() => {
      result.current.addItem(item);
    });

    act(() => result.current.switchFlow('items-first'));

    expect(result.current.wizardState.flow).toBe('items-first');
    expect(result.current.wizardState.currentStep).toBe('items');
    expect(result.current.kitState.box?.id).toBe('box-a');
    expect(result.current.kitState.items).toHaveLength(1);
  });
});
