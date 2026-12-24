/**
 * KitCompareBar — gatilho que faltava para o KitComparisonDialog.
 * A seleção é limitada a 3 kits: o mais antigo sai quando entra o quarto.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { KitCompareBar, nextCompareSelection } from '../KitCompareBar';

describe('nextCompareSelection', () => {
  it('adiciona e remove o mesmo kit ao clicar de novo', () => {
    const um = nextCompareSelection([], 'a');
    expect(um).toEqual(['a']);
    expect(nextCompareSelection(um, 'a')).toEqual([]);
  });

  it('descarta o mais antigo quando passa de 3 kits', () => {
    const tres = nextCompareSelection(
      nextCompareSelection(nextCompareSelection([], 'a'), 'b'),
      'c',
    );
    expect(tres).toEqual(['a', 'b', 'c']);
    expect(nextCompareSelection(tres, 'd')).toEqual(['b', 'c', 'd']);
  });
});

describe('KitCompareBar', () => {
  it('desabilita comparar com menos de 2 kits', () => {
    render(<KitCompareBar count={1} onClear={vi.fn()} onCompare={vi.fn()} />);
    expect(screen.getByTestId('kit-compare-bar')).toHaveTextContent('1 kit selecionado');
    expect(screen.getByRole('button', { name: 'Comparar' })).toBeDisabled();
  });

  it('dispara a comparação com 2 kits e limpa a seleção', async () => {
    const onCompare = vi.fn();
    const onClear = vi.fn();
    render(<KitCompareBar count={2} onClear={onClear} onCompare={onCompare} />);
    await userEvent.click(screen.getByRole('button', { name: 'Comparar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onCompare).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('explica como selecionar quando nada está marcado', () => {
    render(<KitCompareBar count={0} onClear={vi.fn()} onCompare={vi.fn()} />);
    expect(screen.getByTestId('kit-compare-bar')).toHaveTextContent('Marque kits com a balança');
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
  });
});
