import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const selectCrmById = vi.fn();
const searchCrm = vi.fn();

vi.mock('@/lib/crm-db', () => ({
  selectCrmById: (...args: unknown[]) => selectCrmById(...args),
  searchCrm: (...args: unknown[]) => searchCrm(...args),
}));

import { FavoritesClientPicker } from '@/components/favorites/FavoritesClientPicker';

const renderPicker = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <FavoritesClientPicker
        selectedClientId="c-1"
        selectedClientName="Metalurgica Alfa Ltda"
        onSelect={() => {}}
      />
    </QueryClientProvider>,
  );
};

describe('FavoritesClientPicker - cliente removido do CRM', () => {
  beforeEach(() => {
    selectCrmById.mockReset();
    searchCrm.mockReset();
    searchCrm.mockResolvedValue({ data: [], count: 0 });
  });

  it('avisa quando o cliente vinculado nao existe mais no CRM', async () => {
    selectCrmById.mockResolvedValue(null);
    renderPicker();

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Cliente removido do CRM');
    });
    expect(selectCrmById).toHaveBeenCalledWith('companies', 'c-1', expect.any(String));
    expect(screen.getByText('Metalurgica Alfa Ltda')).toBeTruthy();
  });

  it('nao acusa remocao quando o cliente existe', async () => {
    selectCrmById.mockResolvedValue({ id: 'c-1', razao_social: 'Metalurgica Alfa Ltda' });
    renderPicker();

    await waitFor(() => {
      expect(selectCrmById).toHaveBeenCalled();
    });
    expect(screen.getByText('Cliente vinculado')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falha de rede nao marca o cliente como removido', async () => {
    selectCrmById.mockRejectedValue(new Error('network down'));
    renderPicker();

    await waitFor(() => {
      expect(selectCrmById).toHaveBeenCalled();
    });
    expect(screen.getByText('Cliente vinculado')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
