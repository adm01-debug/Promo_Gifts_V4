/**
 * Prova que `/kit/:token` é uma rota PÚBLICA (não exige login).
 *
 * `kit_share_tokens` existia em produção com schema completo, policy de
 * vendedor e três gatilhos, mas nenhuma rota consumia o token: todo link
 * gerado caía em página não encontrada, e `src/lib/rbac/route-matrix.public.ts`
 * declarava `/kit/:token` como pública sem que a rota existisse.
 *
 * Este teste trava a rota em `public-routes`: qualquer PR que a remova, ou que
 * a mova para dentro do ProtectedRoute, falha aqui.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes } from 'react-router-dom';
import { publicRoutes } from '../public-routes';
import { RBAC_ROUTES } from '@/lib/rbac/route-matrix';

vi.mock('../lazy-pages', async () => {
  const React = await import('react');
  return {
    Auth: () => React.createElement('div', { 'data-testid': 'auth' }, 'Auth'),
    ResetPassword: () => React.createElement('div', null, 'ResetPassword'),
    ForgotPasswordConfirmation: () => React.createElement('div', null, 'Forgot'),
    SSOCallbackPage: () => React.createElement('div', null, 'SSO'),
    Unauthorized: () => React.createElement('div', null, 'Unauthorized'),
    TermsPage: () => React.createElement('div', null, 'Termos'),
    PrivacyPage: () => React.createElement('div', null, 'Privacidade'),
    PublicMagazineView: () => React.createElement('div', null, 'Revista'),
    RecipientMagazineView: () => React.createElement('div', null, 'Revista por cliente'),
    MagazinePrintPage: () => React.createElement('div', null, 'Impressao'),
    QuoteApprovalPage: () => React.createElement('div', null, 'Aprovacao'),
    PublicQuoteApprovalPage: () => React.createElement('div', null, 'Aprovacao publica'),
    PublicKitPage: () => React.createElement('div', { 'data-testid': 'kit-publico' }, 'Kit'),
    PublicCollectionPage: () => React.createElement('div', null, 'Colecao'),
  };
});

describe('publicRoutes — kit compartilhado por token', () => {
  it('/kit/:token renderiza o kit sem autenticação', () => {
    render(
      <MemoryRouter initialEntries={['/kit/tok-abcdefgh']}>
        <Routes>{publicRoutes}</Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('kit-publico')).toBeInTheDocument();
    expect(screen.queryByTestId('auth')).not.toBeInTheDocument();
  });

  it('a matriz de rotas públicas e a árvore de rotas concordam sobre /kit/:token', () => {
    // A matriz já declarava a rota antes de ela existir. Agora bate.
    const entrada = RBAC_ROUTES.find((r) => r.path === '/kit/:token');
    expect(entrada).toBeDefined();
    expect(entrada?.guard).toBe('public');
  });
});
