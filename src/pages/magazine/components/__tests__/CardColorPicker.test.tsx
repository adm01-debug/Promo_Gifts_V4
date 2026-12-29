import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CardColorPicker } from '../CardColorPicker';
import { withChosenColor } from '../../utils/chosenColor';
import type { Product, ProductColor } from '@/types/product-catalog';

const colors: ProductColor[] = ['Azul', 'Preto', 'Branco', 'Verde'].map((name) => ({
  name,
  hex: '#000000',
  group: name,
}));

describe('cor do card do catálogo da revista', () => {
  it('escolhe a variante, inclusive entre as cores do "+N"', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <CardColorPicker productName="Caneca" colors={colors} selected="Azul" onSelect={onSelect} />,
    );
    expect(screen.getByRole('button', { name: 'Cor Azul' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Cor Preto' }));
    await user.click(screen.getByRole('button', { name: 'Mais 1 cores de Caneca' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Verde' }));
    expect(onSelect.mock.calls).toEqual([['Preto'], ['Verde']]);
  });

  it('a cor escolhida vai na frente, que é a variante gravada no item', () => {
    const product = { id: 'p1', colors } as unknown as Product;
    expect(withChosenColor(product, 'Branco').colors.map((c) => c.name)).toEqual([
      'Branco',
      'Azul',
      'Preto',
      'Verde',
    ]);
    expect(withChosenColor(product, undefined)).toBe(product);
  });
});
