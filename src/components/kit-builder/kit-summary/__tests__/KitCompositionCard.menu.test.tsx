import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { KitCompositionCard } from '@/components/kit-builder/kit-summary/KitCompositionCard';
import type { KitState } from '@/lib/kit-builder/types';

const kitState: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: null,
  items: [
    {
      id: 'p1',
      lineId: 'p1:base',
      name: 'Caneca',
      sku: 'CAN',
      imageUrl: null,
      price: 10,
      width: 5,
      height: 5,
      depth: 5,
      volume: 125,
      quantity: 1,
    },
  ],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 125,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 10,
  personalizationPrice: 0,
  totalPrice: 10,
  isValid: true,
  validationErrors: [],
};

describe('menu por linha da composição', () => {
  it('troca e remove a linha certa', async () => {
    const user = userEvent.setup();
    const onReplaceItem = vi.fn();
    const onRemoveItem = vi.fn();
    render(
      <MemoryRouter>
        <KitCompositionCard
          kitState={kitState}
          kitQuantity={1}
          stockByProduct={new Map()}
          onReplaceItem={onReplaceItem}
          onRemoveItem={onRemoveItem}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Ações de Caneca' }));
    await user.click(await screen.findByRole('menuitem', { name: /trocar item/i }));
    expect(onReplaceItem).toHaveBeenCalledWith('p1:base');

    await user.click(screen.getByRole('button', { name: 'Ações de Caneca' }));
    await user.click(await screen.findByRole('menuitem', { name: /remover do kit/i }));
    expect(onRemoveItem).toHaveBeenCalledWith('p1:base');
  });
});
