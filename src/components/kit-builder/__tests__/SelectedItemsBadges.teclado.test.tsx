import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SelectedItemsBadges } from '@/components/kit-builder/SelectedItemsBadges';
import type { KitItem } from '@/lib/kit-builder';

vi.mock('@/components/kit-builder/VariantSelector', () => ({ VariantSelector: () => null }));

const item = (id: string, name: string): KitItem => ({
  id,
  name,
  sku: id,
  imageUrl: null,
  price: 10,
  width: 5,
  height: 5,
  depth: 5,
  volume: 125,
  quantity: 1,
});

describe('itens do kit pelo teclado', () => {
  it('reordena pelos botões, sem arrastar, e desabilita nas pontas', () => {
    const onReorder = vi.fn();
    render(
      <SelectedItemsBadges
        items={[item('a', 'Caneca'), item('b', 'Caderno')]}
        onRemoveItem={vi.fn()}
        onUpdateQuantity={vi.fn()}
        onUpdateVariant={vi.fn()}
        onReorder={onReorder}
      />,
    );

    expect(screen.getByRole('button', { name: 'Mover Caneca para antes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Caderno para depois' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Mover Caneca para depois' }));
    expect(onReorder).toHaveBeenCalledWith(0, 1);
  });

  it('a alça de arrastar recebe foco e tem nome', () => {
    render(
      <SelectedItemsBadges
        items={[item('a', 'Caneca')]}
        onRemoveItem={vi.fn()}
        onUpdateQuantity={vi.fn()}
        onUpdateVariant={vi.fn()}
        onReorder={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Reordenar Caneca' })).toHaveAttribute(
      'tabindex',
      '0',
    );
  });
});
