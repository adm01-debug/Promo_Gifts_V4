import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../render-helpers';
import { KitMobileSummaryBar } from '@/components/kit-builder/KitMobileSummaryBar';
import type { KitState } from '@/lib/kit-builder';
import { applyKitDiscount } from '@/lib/kit-builder/quantity-discount';

const discountMock = vi.hoisted(() => ({ percent: 0 }));
vi.mock('@/hooks/kit-builder/useKitQuantityDiscount', () => ({
  useKitQuantityDiscount: () => ({
    discountFor: (_quantity: number, subtotal: number) =>
      discountMock.percent ? applyKitDiscount(subtotal, discountMock.percent, null) : null,
    isError: false,
  }),
}));

const kitState: KitState = {
  name: 'Kit mobile',
  kitType: 'montado',
  box: null,
  items: [
    {
      id: 'i1',
      name: 'Caneca',
      sku: 'CAN',
      imageUrl: null,
      price: 40,
      width: 8,
      height: 9,
      depth: 8,
      volume: 576,
      quantity: 1,
    },
  ],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 0,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 0,
  personalizationPrice: 0,
  totalPrice: 125,
  isValid: false,
  validationErrors: [],
};

describe('KitMobileSummaryBar', () => {
  beforeEach(() => {
    discountMock.percent = 0;
  });

  it('separa o preço por kit do total do pedido', () => {
    renderWithProviders(
      <KitMobileSummaryBar kitState={kitState} kitQuantity={3}>
        <p>Conteúdo do resumo</p>
      </KitMobileSummaryBar>,
    );

    const trigger = screen.getByRole('button', { name: 'Abrir resumo do kit' });
    expect(trigger).toHaveTextContent(/R\$\s*40,00 \/kit/);
    expect(trigger).toHaveTextContent(/Total R\$\s*120,00 · 3 kits/);
  });

  it('aplica o desconto por quantidade no preço por kit e no total', () => {
    discountMock.percent = 10;
    renderWithProviders(
      <KitMobileSummaryBar kitState={kitState} kitQuantity={3}>
        <p>Conteúdo do resumo</p>
      </KitMobileSummaryBar>,
    );

    const trigger = screen.getByRole('button', { name: 'Abrir resumo do kit' });
    expect(trigger).toHaveTextContent(/R\$\s*36,00 \/kit/);
    expect(trigger).toHaveTextContent(/Total R\$\s*108,00 · 3 kits · 10% de desconto/);
  });

  it('mantém um único botão interativo no gatilho do drawer', () => {
    renderWithProviders(
      <KitMobileSummaryBar kitState={kitState} kitQuantity={3}>
        <p>Conteúdo do resumo</p>
      </KitMobileSummaryBar>,
    );

    const trigger = screen.getByRole('button', { name: 'Abrir resumo do kit' });
    expect(trigger.querySelector('button')).toBeNull();
    expect(trigger.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('mostra "Preço pendente" com personalização habilitada sem preço (P0 #51)', () => {
    renderWithProviders(
      <KitMobileSummaryBar
        kitState={{
          ...kitState,
          personalization: { box: { enabled: true, techniqueName: 'Laser' }, items: {} },
        }}
        kitQuantity={3}
      >
        <p>Conteúdo do resumo</p>
      </KitMobileSummaryBar>,
    );

    const trigger = screen.getByRole('button', { name: 'Abrir resumo do kit' });
    expect(trigger).toHaveTextContent('Preço pendente');
    expect(trigger).not.toHaveTextContent(/R\$\s*120,00/);
  });

  it('mantém o total quando a personalização tem preço', () => {
    renderWithProviders(
      <KitMobileSummaryBar
        kitState={{
          ...kitState,
          personalization: {
            box: { enabled: true, techniqueName: 'Laser', estimatedPrice: 2 },
            items: {},
          },
        }}
        kitQuantity={3}
      >
        <p>Conteúdo do resumo</p>
      </KitMobileSummaryBar>,
    );

    const trigger = screen.getByRole('button', { name: 'Abrir resumo do kit' });
    // 3 × R$ 40,00 de itens + 3 × R$ 2,00 de gravação da caixa.
    expect(trigger).toHaveTextContent(/Total R\$\s*126,00/);
    expect(trigger).not.toHaveTextContent('Preço pendente');
  });
});
