/**
 * Orçamento, kit, revista e coleção não abrem mais por link público: cada endereço antigo mostra
 * o aviso, sem login e sem consultar nada.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Routes } from 'react-router-dom';
import { publicRoutes } from '../public-routes';

vi.mock('../lazy-pages', async () => {
  const React = await import('react');
  const tela = (nome: string) => () => React.createElement('div', { 'data-testid': nome }, nome);
  return {
    Auth: tela('auth'),
    ResetPassword: tela('reset'),
    ForgotPasswordConfirmation: tela('forgot'),
    SSOCallbackPage: tela('sso'),
    Unauthorized: tela('unauthorized'),
    TermsPage: tela('termos'),
    PrivacyPage: tela('privacidade'),
  };
});

describe('publicRoutes — endereços de link público antigos', () => {
  it.each([
    '/aprovar/abc123',
    '/aprovacao/abc123',
    '/kit/abc123',
    '/revista-publica/abc123',
    '/r/abcde12345?s=acme',
    '/colecao-publica/abc123',
    '/magazine/print?token=abc123',
  ])('%s mostra o aviso e nada do material', (endereco) => {
    const consulta = vi.spyOn(globalThis, 'fetch');
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[endereco]}>
          <Routes>{publicRoutes}</Routes>
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(
      screen.getByRole('heading', { name: 'Este link não está mais disponível' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/fale com o seu vendedor/i)).toBeInTheDocument();
    expect(screen.queryByTestId('auth')).not.toBeInTheDocument();
    expect(consulta).not.toHaveBeenCalled();
    consulta.mockRestore();
  });
});
