import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfileSecurityCard } from '../ProfileSecurityCard';

const { auth, listFactors, unenroll, refreshSession, verifyTotp } = vi.hoisted(() => ({
  auth: {
    hasMFA: true,
    isSupervisorOrAbove: false,
    rolesLoaded: true,
    refreshAAL: vi.fn(),
  },
  listFactors: vi.fn(),
  unenroll: vi.fn(),
  refreshSession: vi.fn(),
  verifyTotp: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { mfa: { listFactors, unenroll }, refreshSession } },
}));
vi.mock('@/lib/auth/verifyTotp', () => ({ verifyTotp }));
vi.mock('@/components/auth/KnownDevicesManager', () => ({
  KnownDevicesManager: () => <p>aparelhos</p>,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const typeCode = () =>
  fireEvent.change(screen.getByLabelText(/Código de 6 dígitos/), { target: { value: '123456' } });

describe('ProfileSecurityCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.hasMFA = true;
    auth.isSupervisorOrAbove = false;
    listFactors.mockResolvedValue({
      data: { totp: [{ id: 'f1', status: 'verified' }] },
      error: null,
    });
    unenroll.mockResolvedValue({ error: null });
  });

  it('quem é obrigado a ter o segundo fator não vê como desligar', () => {
    auth.isSupervisorOrAbove = true;
    render(<ProfileSecurityCard />);

    expect(screen.queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(screen.getByText(/não pode ser desligada/)).toBeInTheDocument();
    expect(screen.getByText('aparelhos')).toBeInTheDocument();
  });

  it('desliga só depois de conferir o código atual', async () => {
    verifyTotp.mockResolvedValue(null);
    render(<ProfileSecurityCard />);

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    expect(unenroll).not.toHaveBeenCalled();
    typeCode();
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(unenroll).toHaveBeenCalledWith({ factorId: 'f1' }));
    expect(verifyTotp).toHaveBeenCalledWith('123456');
  });

  it('código errado mantém o segundo fator ligado', async () => {
    verifyTotp.mockResolvedValue('Código inválido.');
    render(<ProfileSecurityCard />);

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    typeCode();
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido.');
    expect(unenroll).not.toHaveBeenCalled();
  });
});
