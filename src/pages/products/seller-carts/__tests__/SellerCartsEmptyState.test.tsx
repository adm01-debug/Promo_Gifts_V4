import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SellerCartsEmptyState } from '../SellerCartsEmptyState';

const abrir = (isError: boolean, client = new QueryClient()) => {
  const onCreate = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <SellerCartsEmptyState isError={isError} onCreate={onCreate} />
    </QueryClientProvider>,
  );
  return onCreate;
};

describe('carrinhos: estado vazio', () => {
  it('vazio de verdade oferece criar o primeiro', () => {
    const onCreate = abrir(false);
    fireEvent.click(screen.getByRole('button', { name: /criar primeiro carrinho/i }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('falha de leitura não oferece criar, só tentar de novo', () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    abrir(true, client);

    expect(screen.queryByRole('button', { name: /criar/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['seller-carts'] });
  });
});
