import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SalesOverviewChart } from '../SalesOverviewChart';

const refetch = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/intelligence', () => ({
  useSalesHistoryMacro: () => ({ data: undefined, isLoading: false, isError: true, refetch }),
}));

describe('vendas internas: falha de leitura', () => {
  it('mostra erro com nova tentativa, não "nenhum dado de vendas"', () => {
    render(<SalesOverviewChart />);

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar');
    expect(screen.queryByText(/Nenhum dado de vendas/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
