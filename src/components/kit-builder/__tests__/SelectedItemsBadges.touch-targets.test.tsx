import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SelectedItemsBadges } from '../SelectedItemsBadges';
import { getKitItemLineId, type KitItem } from '@/lib/kit-builder';

const item: KitItem = {
  id: 'p1',
  name: 'Caneca',
  sku: 'SKU-1',
  imageUrl: null,
  price: 10,
  width: 8,
  height: 9,
  depth: 8,
  volume: 576,
  quantity: 3,
};

function renderBadges(onUpdateQuantity = vi.fn(), onRemoveItem = vi.fn()) {
  render(
    <SelectedItemsBadges
      items={[item]}
      onRemoveItem={onRemoveItem}
      onUpdateQuantity={onUpdateQuantity}
      onUpdateVariant={vi.fn()}
    />,
  );
  return { onUpdateQuantity, onRemoveItem };
}

describe('SelectedItemsBadges — alvos de toque', () => {
  it('não estende o alvo dos botões sobre os vizinhos (gap de 2px)', () => {
    renderBadges();
    const buttons = [
      screen.getByLabelText('Diminuir quantidade'),
      screen.getByLabelText('Aumentar quantidade'),
      screen.getByLabelText('Fechar'),
    ];

    for (const button of buttons) {
      // O container usa gap-0.5 (2px). Um inset menor que -1px faz o
      // pseudo-elemento invadir o botão vizinho e o clique errado.
      expect(button.className).toContain('before:inset-[-1px]');
      expect(button.className).not.toContain('before:inset-[-12px]');
    }
  });

  it('clique em "−" com quantidade > 1 decrementa, sem cair no "+"', () => {
    const { onUpdateQuantity, onRemoveItem } = renderBadges();

    fireEvent.click(screen.getByLabelText('Diminuir quantidade'));

    expect(onUpdateQuantity).toHaveBeenCalledWith(getKitItemLineId(item), 2);
    expect(onRemoveItem).not.toHaveBeenCalled();
  });

  it('clique em "×" remove o item', () => {
    const { onUpdateQuantity, onRemoveItem } = renderBadges();

    fireEvent.click(screen.getByTestId('remove-kit-item'));

    expect(onRemoveItem).toHaveBeenCalledWith(getKitItemLineId(item));
    expect(onUpdateQuantity).not.toHaveBeenCalled();
  });
});