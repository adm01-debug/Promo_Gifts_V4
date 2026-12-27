import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitStockForecastCard } from '@/components/kit-builder/KitStockForecastCard';
import type { KitStockForecast } from '@/hooks/kit-builder/useKitStockForecast';

const forecast = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('@/hooks/kit-builder', () => ({
  useKitStockForecast: () => ({ data: forecast.data, isLoading: false }),
}));

const renderCard = (data: KitStockForecast) => {
  forecast.data = data;
  render(
    <MemoryRouter>
      <KitStockForecastCard items={[]} kitQuantity={100} />
    </MemoryRouter>,
  );
};

describe('KitStockForecastCard', () => {
  beforeEach(() => {
    forecast.data = undefined;
  });

  it('diz para quantos kits o estoque dá', () => {
    renderCard({ idealClosingDate: null, bufferDays: 3, itemsAtRisk: [], ready: true });

    expect(screen.getByRole('heading', { name: 'Estoque' })).toBeInTheDocument();
    expect(screen.getByText('Estoque suficiente para 100 kits')).toBeInTheDocument();
  });

  it('leva ao item que está em falta', () => {
    renderCard({
      idealClosingDate: null,
      bufferDays: 3,
      itemsAtRisk: [
        { itemId: 'p1', itemName: 'Caneca', deficit: 20, nextEntryDate: null, nextEntryQty: 0 },
      ],
      ready: false,
    });

    expect(screen.getByText('Falta estoque para 100 kits')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Caneca' })).toHaveAttribute('href', '/produto/p1');
  });
});
