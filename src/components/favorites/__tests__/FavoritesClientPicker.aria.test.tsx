import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FavoritesClientPicker } from '@/components/favorites/FavoritesClientPicker';

vi.mock('@/lib/crm-db', () => ({
  selectCrmById: vi.fn().mockResolvedValue({ id: 'c-1' }),
  searchCrm: vi.fn().mockResolvedValue([]),
}));

describe('FavoritesClientPicker — botão de limpar', () => {
  it('tem nome para leitor de tela e limpa o cliente', () => {
    const onSelect = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FavoritesClientPicker
          selectedClientId="c-1"
          selectedClientName="Alfa"
          onSelect={onSelect}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Limpar cliente selecionado' }));

    expect(onSelect).toHaveBeenCalledWith(null);
  });
});
