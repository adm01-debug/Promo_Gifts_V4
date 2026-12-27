import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { KitCompositionCard } from '../KitCompositionCard';
import type { KitState } from '@/lib/kit-builder';

const kitState: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: null,
  items: [
    {
      id: 'p1',
      name: 'Camiseta',
      sku: 'CAM-1',
      imageUrl: null,
      price: 30,
      width: 1,
      height: 1,
      depth: 1,
      volume: 1,
      quantity: 2,
      selectedColor: { name: 'Azul' },
      selectedSize: 'M',
    },
  ],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 2,
  availableVolume: 0,
  boxPrice: 0,
  itemsPrice: 60,
  personalizationPrice: 0,
  totalPrice: 60,
  volumeUsagePercent: 0,
  totalWeight: 0,
  isValid: true,
  validationErrors: [],
};

describe('KitCompositionCard', () => {
  it('mostra a variante escolhida e volta para os itens', () => {
    const onEditItems = vi.fn();
    render(
      <MemoryRouter>
        <KitCompositionCard
          kitState={kitState}
          kitQuantity={10}
          stockByProduct={new Map()}
          onEditItems={onEditItems}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Cor: Azul · Tamanho: M')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar itens' }));
    expect(onEditItems).toHaveBeenCalledTimes(1);
  });

  it('a tabela rola para o lado em tela estreita', () => {
    render(
      <MemoryRouter>
        <KitCompositionCard kitState={kitState} kitQuantity={10} stockByProduct={new Map()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('table').parentElement).toHaveClass('overflow-x-auto');
  });
});
