import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { KitState } from '@/lib/kit-builder';
import { KitStatsCards } from '../KitStatsCards';

const kit = (pesos: Array<number | null>) =>
  ({
    box: null,
    items: pesos.map((weight, i) => ({ id: `i${i}`, weight, quantity: 1 })),
    totalWeight: 300,
  }) as unknown as KitState;

const abrir = (pesos: Array<number | null>) =>
  render(
    <KitStatsCards kitState={kit(pesos)} totalItems={2} itemsCount={2} personalizedCount={0} />,
  );

describe('KitStatsCards: peso', () => {
  it('avisa que o peso é parcial quando falta peso no cadastro', () => {
    abrir([300, null, 0]);
    expect(screen.getByText('Peso parcial')).toBeInTheDocument();
    expect(screen.getByTestId('kit-peso-parcial')).toHaveTextContent('2 peças sem peso no cadastro');
  });

  it('mostra peso estimado quando todas as peças têm peso', () => {
    abrir([100, 200]);
    expect(screen.getByText('Peso estimado')).toBeInTheDocument();
    expect(screen.queryByTestId('kit-peso-parcial')).not.toBeInTheDocument();
  });
});
