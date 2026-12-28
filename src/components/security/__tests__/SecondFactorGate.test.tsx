import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SecondFactorGate } from '../SecondFactorGate';

const { auth } = vi.hoisted(() => ({
  auth: {
    user: { id: 'u1' },
    hasMFA: true,
    currentAAL: 'aal1',
    rolesLoaded: true,
    isSupervisorOrAbove: false,
    refreshAAL: vi.fn(),
    signOut: vi.fn(),
  },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/auth/verifyTotp', () => ({ verifyTotp: vi.fn() }));

const renderGate = () =>
  render(
    <SecondFactorGate>
      <p>conteúdo</p>
    </SecondFactorGate>,
  );

describe('SecondFactorGate', () => {
  beforeEach(() => {
    auth.hasMFA = true;
    auth.currentAAL = 'aal1';
    auth.isSupervisorOrAbove = false;
  });

  it('pede o código antes de mostrar o sistema a quem ligou o segundo fator', () => {
    renderGate();

    expect(screen.queryByText('conteúdo')).toBeNull();
    expect(screen.getByLabelText(/Código de 6 dígitos/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it.each([
    ['sem segundo fator', { hasMFA: false }],
    ['já verificado', { currentAAL: 'aal2' }],
    ['supervisor segue a regra das áreas restritas', { isSupervisorOrAbove: true }],
  ])('libera direto: %s', (_caso, patch) => {
    Object.assign(auth, patch);
    renderGate();

    expect(screen.getByText('conteúdo')).toBeInTheDocument();
  });
});
