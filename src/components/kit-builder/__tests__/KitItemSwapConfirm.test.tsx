import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useKitItemSwapConfirm } from '@/components/kit-builder/KitItemSwapConfirm';
import { describeItemSwapLoss } from '@/lib/kit-builder/replace-item';
import type { KitItem, KitState } from '@/lib/kit-builder/types';

const item = (id: string, allowsPersonalization: boolean): KitItem => ({
  id,
  lineId: `${id}:base`,
  name: id,
  sku: id,
  imageUrl: null,
  price: 10,
  width: 5,
  height: 5,
  depth: 5,
  volume: 125,
  quantity: 1,
  allowsPersonalization,
});

const state: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: null,
  items: [item('caneca', true)],
  personalization: {
    box: { enabled: false },
    items: { 'caneca:base': { enabled: true, techniqueName: 'Laser', artworkUrl: 'logo.png' } },
  },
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

describe('troca de item com gravação', () => {
  it('só há perda quando o substituto não aceita gravação', () => {
    expect(describeItemSwapLoss(state.personalization, 'caneca:base', item('b', true))).toBeNull();
    expect(describeItemSwapLoss(state.personalization, 'caneca:base', item('b', false))).toEqual([
      'Técnica: Laser',
      'Arte anexada a esta linha',
    ]);
  });

  it('só troca depois da confirmação', () => {
    const onReplace = vi.fn(() => ({ fits: true }));
    const { result } = renderHook(() => useKitItemSwapConfirm(state, onReplace));
    const substitute = item('garrafa', false);

    act(() => {
      result.current.handleReplaceItem('caneca:base', substitute);
    });
    expect(onReplace).not.toHaveBeenCalled();

    render(result.current.confirmDialog);
    fireEvent.click(screen.getByRole('button', { name: /trocar e descartar/i }));
    expect(onReplace).toHaveBeenCalledWith('caneca:base', substitute);
  });
});
