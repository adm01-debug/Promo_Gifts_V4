import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const toastWarning = vi.fn();
vi.mock('sonner', () => ({
  toast: { warning: (...args: unknown[]) => toastWarning(...args), error: vi.fn(), success: vi.fn() },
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
import type { KitBox } from '@/lib/kit-builder';

const boxA = { id: 'box-a', name: 'Caixa A', productId: 'prod-a' } as unknown as KitBox;
const boxB = { id: 'box-b', name: 'Caixa B', productId: 'prod-b' } as unknown as KitBox;

const configuredBox = {
  enabled: true,
  techniqueId: 'tech-1',
  techniqueName: 'Hot Stamping',
  positionCode: 'LADO-B',
  positionName: 'Lado B',
  estimatedPrice: 2.5,
  totalPrice: 250,
  pricedQuantity: 1,
  artworkUrl: 'https://cdn.example/arte.png',
};

describe('useKitBuilder.selectBox', () => {
  beforeEach(() => toastWarning.mockClear());

  it('invalida a personalização cotada para a embalagem anterior', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(boxA));
    act(() => result.current.setBoxPersonalization(configuredBox));

    act(() => result.current.selectBox(boxB));

    const box = result.current.kitState.personalization.box;
    expect(box.enabled).toBe(true);
    expect(box.techniqueId).toBeUndefined();
    expect(box.positionCode).toBeUndefined();
    expect(box.estimatedPrice).toBeUndefined();
    expect(box.artworkUrl).toBe('https://cdn.example/arte.png');
    expect(toastWarning).toHaveBeenCalledTimes(1);
  });

  it('preserva a personalização quando a caixa é a mesma', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(boxA));
    act(() => result.current.setBoxPersonalization(configuredBox));

    act(() => result.current.selectBox(boxA));

    expect(result.current.kitState.personalization.box.techniqueId).toBe('tech-1');
    expect(toastWarning).not.toHaveBeenCalled();
  });

  it('não avisa nem mexe quando não havia gravação configurada', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(boxA));
    act(() => result.current.setBoxPersonalization({ enabled: false }));

    act(() => result.current.selectBox(boxB));

    expect(result.current.kitState.personalization.box.techniqueId).toBeUndefined();
    expect(toastWarning).not.toHaveBeenCalled();
  });
});
