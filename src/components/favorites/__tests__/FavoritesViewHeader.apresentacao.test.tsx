import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Product } from '@/types/product-catalog';
import { FavoritesViewHeader } from '../FavoritesViewHeader';

vi.mock('../ExportFavoritesButton', () => ({ ExportFavoritesButton: () => null }));
vi.mock('../FavoritesHeatmap', () => ({ FavoritesHeatmap: () => null }));
vi.mock('../FavoritePresentationLauncher', () => ({
  FavoritePresentationLauncher: ({ products }: { products: Product[] }) => (
    <p>apresentando: {products.map((p) => p.name).join(', ')}</p>
  ),
}));

const product = (id: string, name: string) => ({ id, name, price: 1 }) as unknown as Product;

describe('apresentação dos favoritos', () => {
  it('mostra o que está na grade, na mesma ordem', () => {
    const caneta = product('1', 'Caneta');
    const mochila = product('2', 'Mochila');
    render(
      <MemoryRouter>
        <FavoritesViewHeader
          list={null}
          itemCount={2}
          sort="recent"
          onSortChange={vi.fn()}
          products={[caneta, mochila]}
          presentationProducts={[mochila]}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Apresentar lista' }));

    expect(screen.getByText('apresentando: Mochila')).toBeTruthy();
  });
});
