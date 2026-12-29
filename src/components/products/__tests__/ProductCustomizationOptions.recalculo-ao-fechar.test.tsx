/**
 * Mudou a quantidade e fechou o editor antes dos 400 ms do debounce: o preço da
 * faixa nova tem de chegar ao orçamento mesmo assim.
 */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calculatePrice: vi.fn() }));
vi.mock('@/hooks/products/useProductCustomizationOptions', () => ({
  useProductCustomizationOptions: () => ({
    data: { locations: [], techniques: [], sizes: [] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/simulation/useCustomizationPrice', () => ({
  useCustomizationPriceCalculator: () => ({ calculatePrice: h.calculatePrice }),
}));
vi.mock('../customization/LocationPanel', () => ({ LocationPanel: () => null }));

import type { PersonalizationItem } from '@/types/customization';
import { ProductCustomizationOptions } from '../ProductCustomizationOptions';

const preco = (quantidade: number, total: number) =>
  ({ success: true, quantidade, total }) as unknown as PersonalizationItem['price'];

const GRAVACAO = {
  locationCode: 'LADO_A',
  techniqueId: 'tec-1',
  numberOfColors: 1,
  price: preco(100, 500),
} as PersonalizationItem;

describe('ProductCustomizationOptions: recálculo pendente', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    h.calculatePrice.mockReset();
    h.calculatePrice.mockResolvedValue(preco(500, 1500));
  });
  afterEach(() => vi.useRealTimers());

  function abrir() {
    const onSelectionChange = vi.fn();
    const iniciais = [GRAVACAO];
    const tela = (quantity: number) => (
      <ProductCustomizationOptions
        productId="p1"
        quantity={quantity}
        initialPersonalizations={iniciais}
        onSelectionChange={onSelectionChange}
      />
    );
    const r = render(tela(100));
    r.rerender(tela(500));
    return { ...r, onSelectionChange };
  }

  it('fechar antes do debounce ainda grava o preço da faixa nova', async () => {
    const { unmount, onSelectionChange } = abrir();
    unmount();
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(h.calculatePrice).toHaveBeenCalledTimes(1);
    expect(h.calculatePrice).toHaveBeenCalledWith(expect.objectContaining({ quantidade: 500 }));
    expect(onSelectionChange).toHaveBeenCalledWith([
      expect.objectContaining({ price: preco(500, 1500) }),
    ]);
  });

  it('depois de recalcular no tempo normal, fechar não recalcula de novo', async () => {
    const { unmount } = abrir();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    unmount();
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(h.calculatePrice).toHaveBeenCalledTimes(1);
  });
});
