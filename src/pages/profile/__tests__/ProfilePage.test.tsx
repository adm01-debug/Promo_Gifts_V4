import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { select, update, refreshProfile, toastError, toastSuccess, withdraw, signOut } = vi.hoisted(
  () => ({
    withdraw: vi.fn(),
    signOut: vi.fn(),
    select: vi.fn(),
    update: vi.fn(),
    refreshProfile: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
  }),
);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      update: (values: unknown) => {
        update(values);
        return { eq: () => ({ select }) };
      },
    }),
  },
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'vendedor@exemplo.com' },
    profile: { full_name: 'Ana Souza', phone: null },
    role: 'vendedor',
    rolesLoaded: true,
    isLoading: false,
    refreshProfile,
    signOut,
  }),
}));
vi.mock('@/lib/legal/consentWithdrawal', () => ({ withdrawConsent: withdraw }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: toastSuccess } }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));
vi.mock('@/components/RoleBadge', () => ({ RoleBadge: () => <span /> }));
vi.mock('@/components/auth/PasswordStrengthIndicator', () => ({
  PasswordStrengthIndicator: () => null,
}));
vi.mock('@/services/authService', () => ({ authService: { updatePasswordSafe: vi.fn() } }));
vi.mock('@/pages/profile/ProfileSecurityCard', () => ({ ProfileSecurityCard: () => null }));

import ProfilePage from '../ProfilePage';

const renderPage = () =>
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  );

describe('ProfilePage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('salva nome e telefone da própria pessoa e recarrega o perfil', async () => {
    select.mockResolvedValue({ data: [{ user_id: 'u1' }], error: null });
    renderPage();

    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: ' 11 90000-0000 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(update).toHaveBeenCalledWith({ full_name: 'Ana Souza', phone: '11 90000-0000' });
    expect(refreshProfile).toHaveBeenCalled();
  });

  it('não diz que salvou quando o banco não altera nenhuma linha', async () => {
    select.mockResolvedValue({ data: [], error: null });
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('retirar o aceite avisa antes, grava e encerra a sessão', async () => {
    withdraw.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Retirar aceite' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Nada é apagado');
    expect(withdraw).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retirar e sair' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ allDevices: true }));
    expect(withdraw).toHaveBeenCalledWith('u1');
  });
});
