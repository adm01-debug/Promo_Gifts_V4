/**
 * Prova de render da prévia em hover: o gatilho renderiza o filho e o conteúdo
 * só aparece depois do gesto — nada é injetado na árvore antes disso.
 */
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductHoverPreview } from '../ProductHoverPreview';
import type { Product } from '@/hooks/products';

vi.mock('@/contexts/ThemeContext', () => ({ useTheme: () => ({ actualTheme: 'dark' }) }));

const PRODUTO = {
  id: 'p1',
  name: 'Caneca Térmica',
  sku: 'SKU-1',
  price: 29.9,
  images: [],
  colors: [],
  minQuantity: 10,
} as unknown as Product;

afterEach(cleanup);

function montar() {
  return render(
    <MemoryRouter>
      <ProductHoverPreview product={PRODUTO}>
        <span>Caneca Térmica</span>
      </ProductHoverPreview>
    </MemoryRouter>,
  );
}

describe('ProductHoverPreview', () => {
  it('renderiza o gatilho com o conteúdo original', () => {
    montar();
    expect(screen.getByText('Caneca Térmica')).toBeTruthy();
  });

  it('não mostra a prévia antes do hover', () => {
    montar();
    expect(screen.queryByText('SKU-1')).toBeNull();
  });

  it('o gatilho responde ao hover sem quebrar a árvore', async () => {
    const user = userEvent.setup();
    montar();
    await user.hover(screen.getByText('Caneca Térmica'));
    expect(screen.getByText('Caneca Térmica')).toBeTruthy();
  });

  it('produto sem preço mostra "Preço a consultar" no hover, não "R$ 0,00"', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ProductHoverPreview product={{ ...PRODUTO, price: 0 } as Product}>
          <span>Sacola sem preço</span>
        </ProductHoverPreview>
      </MemoryRouter>,
    );
    await user.hover(screen.getByText('Sacola sem preço'));
    expect(await screen.findByText('Preço a consultar', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.queryByText(/R\$\s?0,00/)).toBeNull();
  });
});
