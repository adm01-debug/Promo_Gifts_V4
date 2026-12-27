import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MfaChallengeDialog } from '@/components/security/MfaChallengeDialog';
import { __resetBreakers } from '@/lib/auth/safeAuthCall';

const mfa = vi.hoisted(() => ({
  listFactors: vi.fn(),
  challenge: vi.fn(),
  verify: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { mfa } } }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ refreshAAL: vi.fn(), user: { id: 'u1' } }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const comFator = { data: { totp: [{ id: 'f1', status: 'verified' }] }, error: null };

function abrirEDigitar() {
  render(
    <MemoryRouter>
      <MfaChallengeDialog open />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByTestId('mfa-challenge-code-input'), {
    target: { value: '123456' },
  });
  return screen.getByTestId('mfa-challenge-verify');
}

describe('MfaChallengeDialog — carregamento do fator', () => {
  beforeEach(() => {
    __resetBreakers();
    mfa.listFactors.mockReset();
    mfa.challenge.mockReset().mockResolvedValue({ data: { id: 'c1' }, error: null });
    mfa.verify.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  it('enquanto carrega mostra o estado e mantém "Verificar" desabilitado', () => {
    mfa.listFactors.mockReturnValue(new Promise(() => {}));
    const verificar = abrirEDigitar();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando autenticador');
    expect(verificar).toBeDisabled();
  });

  it('se listFactors falha, "Tentar novamente" recarrega e libera a verificação', async () => {
    mfa.listFactors
      .mockResolvedValueOnce({ data: null, error: { status: 403, message: 'forbidden' } })
      .mockResolvedValue(comFator);
    const verificar = abrirEDigitar();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o seu autenticador.',
    );
    expect(verificar).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(verificar).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(verificar);
    await waitFor(() =>
      expect(mfa.verify).toHaveBeenCalledWith({
        factorId: 'f1',
        challengeId: 'c1',
        code: '123456',
      }),
    );
  });

  it('sem fator verificado mostra erro e não deixa verificar', async () => {
    mfa.listFactors.mockResolvedValue({ data: { totp: [] }, error: null });
    const verificar = abrirEDigitar();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nenhum autenticador verificado foi encontrado.',
    );
    expect(verificar).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeEnabled();
  });
});
