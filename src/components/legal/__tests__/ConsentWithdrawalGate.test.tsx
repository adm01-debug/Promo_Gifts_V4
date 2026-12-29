import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { fetchWithdrawn, reaccept, marker, signOut } = vi.hoisted(() => ({
  fetchWithdrawn: vi.fn(),
  reaccept: vi.fn(),
  marker: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/lib/legal/consentWithdrawal', () => ({
  fetchConsentWithdrawn: fetchWithdrawn,
  reacceptConsent: reaccept,
  hasWithdrawalMarker: marker,
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' }, signOut }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { ConsentWithdrawalGate } from '../ConsentWithdrawalGate';

const renderGate = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ConsentWithdrawalGate>
          <p>tela do sistema</p>
        </ConsentWithdrawalGate>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('ConsentWithdrawalGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchWithdrawn.mockResolvedValue(false);
    signOut.mockResolvedValue(undefined);
    reaccept.mockResolvedValue(undefined);
    marker.mockReturnValue(false);
  });

  it('libera quem não retirou', async () => {
    renderGate();
    expect(screen.queryByText('tela do sistema')).not.toBeInTheDocument();
    expect(await screen.findByText('tela do sistema')).toBeInTheDocument();
  });

  it('quem retirou só entra depois de aceitar de novo', async () => {
    fetchWithdrawn.mockResolvedValue(true);
    renderGate();
    const accept = await screen.findByRole('button', { name: 'Aceitar e continuar' });
    expect(screen.queryByText('tela do sistema')).not.toBeInTheDocument();
    expect(accept).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(accept);

    expect(await screen.findByText('tela do sistema')).toBeInTheDocument();
    expect(reaccept).toHaveBeenCalledWith('u1');
  });

  it('falha na leitura avisa, oferece nova tentativa e não tranca', async () => {
    fetchWithdrawn.mockRejectedValueOnce(new Error('rede'));
    renderGate();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível conferir');
    expect(screen.getByText('tela do sistema')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await vi.waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('falha na leitura não libera quem retirou neste aparelho', async () => {
    fetchWithdrawn.mockRejectedValue(new Error('rede'));
    marker.mockReturnValue(true);
    renderGate();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('tela do sistema')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(signOut).toHaveBeenCalled();
  });
});
