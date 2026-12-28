import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SelectedItemsBadges } from '../SelectedItemsBadges';
import { getKitItemLineId, type KitItem } from '@/lib/kit-builder';

vi.mock('../VariantSelector', () => ({
  VariantSelector: ({ itemId }: { itemId: string }) => (
    <span data-testid={`kit-variant-selector-${itemId}`} />
  ),
}));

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

  it('no celular os botões têm área de toque de 44px', () => {
    renderBadges();
    for (const label of ['Diminuir quantidade', 'Aumentar quantidade', 'Fechar']) {
      const classes = screen.getByLabelText(label).className.split(/\s+/);
      expect(classes).toEqual(expect.arrayContaining(['h-11', 'w-11', 'sm:h-5', 'sm:w-5']));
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

describe('SelectedItemsBadges - remocao da ultima unidade', () => {
  const lastUnit: KitItem = {
    ...item,
    quantity: 1,
    selectedColor: { name: 'Azul' },
    personalization: { enabled: true, techniqueId: 't1' },
  };
  function renderLastUnit() {
    const onUpdateQuantity = vi.fn();
    const onRemoveItem = vi.fn();
    render(
      <SelectedItemsBadges
        items={[lastUnit]}
        onRemoveItem={onRemoveItem}
        onUpdateQuantity={onUpdateQuantity}
        onUpdateVariant={vi.fn()}
      />,
    );
    return { onUpdateQuantity, onRemoveItem };
  }
  it('nao apaga a linha e a personalizacao no primeiro clique', () => {
    const { onRemoveItem, onUpdateQuantity } = renderLastUnit();
    fireEvent.click(screen.getByLabelText('Diminuir quantidade'));
    expect(onRemoveItem).not.toHaveBeenCalled();
    expect(onUpdateQuantity).not.toHaveBeenCalled();
    expect(screen.getByText('Remover este item do kit?')).toBeInTheDocument();
    expect(screen.getByText('Gravação configurada (técnica, área e preço)')).toBeInTheDocument();
    expect(screen.getByText('Cor: Azul')).toBeInTheDocument();
  });
  it('remove so depois da confirmacao', () => {
    const { onRemoveItem } = renderLastUnit();
    fireEvent.click(screen.getByLabelText('Diminuir quantidade'));
    fireEvent.click(screen.getByRole('button', { name: 'Remover item' }));
    expect(onRemoveItem).toHaveBeenCalledWith(getKitItemLineId(lastUnit));
  });
  it('cancelar mantem o item no kit', () => {
    const { onRemoveItem } = renderLastUnit();
    fireEvent.click(screen.getByLabelText('Diminuir quantidade'));
    fireEvent.click(screen.getByRole('button', { name: 'Manter no kit' }));
    expect(onRemoveItem).not.toHaveBeenCalled();
  });
});

describe('SelectedItemsBadges - variante obrigatoria', () => {
  // `products.is_replaceable` nao existe no catalogo: o unico sinal de que o item
  // precisa de cor/tamanho e a lista vinda de product_kit_components.
  it('mostra o seletor de variante mesmo sem isReplaceable no produto', () => {
    const comVariantes: KitItem = {
      ...item,
      allowedVariantIds: ['v1', 'v2'],
    };
    render(
      <SelectedItemsBadges
        items={[comVariantes]}
        onRemoveItem={vi.fn()}
        onUpdateQuantity={vi.fn()}
        onUpdateVariant={vi.fn()}
      />,
    );

    expect(
      screen.getByTestId(`kit-variant-selector-${getKitItemLineId(comVariantes)}`),
    ).toBeInTheDocument();
  });

  it('nao mostra seletor quando o produto nao tem variantes permitidas', () => {
    render(
      <SelectedItemsBadges
        items={[item]}
        onRemoveItem={vi.fn()}
        onUpdateQuantity={vi.fn()}
        onUpdateVariant={vi.fn()}
      />,
    );

    expect(screen.queryByTestId(/kit-variant-selector-/)).not.toBeInTheDocument();
  });
});
