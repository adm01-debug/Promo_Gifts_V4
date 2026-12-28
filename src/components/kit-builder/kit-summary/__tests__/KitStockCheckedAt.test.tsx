import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KitStockCheckedAt } from '../KitStockCheckedAt';

describe('KitStockCheckedAt', () => {
  it('mostra a hora da conferência e permite conferir de novo', () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(
      <KitStockCheckedAt checkedAt={new Date(2026, 0, 5, 14, 7).getTime()} onRefresh={onRefresh} />,
    );

    expect(screen.getByText('Estoque conferido às 14:07')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar estoque' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('não inventa horário antes da primeira resposta', () => {
    const { container } = render(<KitStockCheckedAt checkedAt={0} onRefresh={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });
});
