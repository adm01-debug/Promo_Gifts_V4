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
  // Toda rota publica precisa de um componente: o `vi.mock` nao herda os
  // lazy() reais, e sem estes stubs as rotas de revista caem no mock vazio e
  // o teste inteiro morre no import ("No PublicMagazineView export is defined").
  return {
    Auth: tela('auth'),
    ResetPassword: tela('reset'),
    ForgotPasswordConfirmation: tela('forgot'),
    SSOCallbackPage: tela('sso'),
    Unauthorized: tela('unauthorized'),
    TermsPage: tela('termos'),
    PrivacyPage: tela('privacidade'),
    PublicMagazineView: tela('revista-publica'),
    RecipientMagazineView: tela('revista-destinatario'),
    QuoteApprovalPage: tela('aprovacao'),
    PublicQuoteApprovalPage: tela('aprovacao-publica'),
    PublicKitPage: tela('kit'),
    PublicCollectionPage: tela('colecao-publica'),
    MagazinePrintPage: tela('revista-impressao'),
    LinkIndisponivelPage: tela('link-indisponivel'),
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
  ])('%s mostra o aviso e nada do material', (endereco) => {
    const consulta = vi.spyOn(globalThis, 'fetch');
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[endereco]}>
          <Routes>{publicRoutes}</Routes>
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(screen.getByTestId('link-indisponivel')).toBeInTheDocument();
    // O aviso é o conteúdo real: se a rota deixar de apontar para ele, o
    // cliente que ainda tem link antigo cai no material em vez do aviso.
    expect(screen.queryByTestId('aprovacao')).not.toBeInTheDocument();
    expect(screen.queryByTestId('aprovacao-publica')).not.toBeInTheDocument();
    expect(screen.queryByTestId('kit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('auth')).not.toBeInTheDocument();
    expect(consulta).not.toHaveBeenCalled();
    consulta.mockRestore();
  });
});
