import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../render-helpers';
import { KitMobileSummaryBar } from '@/components/kit-builder/KitMobileSummaryBar';
import type { KitState } from '@/lib/kit-builder';

const kitState: KitState = {
  name: 'Kit mobile',
  kitType: 'montado',
  box: null,
  items: [],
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
    expect(trigger).not.toHaveTextContent(/R\$\s*125,00/);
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
    expect(trigger).toHaveTextContent(/R\$\s*125,00/);
    expect(trigger).not.toHaveTextContent('Preço pendente');
  });
});
