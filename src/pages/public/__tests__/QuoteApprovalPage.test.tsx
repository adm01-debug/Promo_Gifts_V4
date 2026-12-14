import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const portalState = {
  data: null as unknown,
  loading: false,
  error: null as string | null,
  notFound: false,
  reload: vi.fn(),
};

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/quotes/useQuotePublicPortal', () => ({
  useQuotePublicPortal: () => portalState,
  signQuoteResponse: vi.fn().mockResolvedValue(true),
  sha256Hex: vi.fn().mockResolvedValue('hash'),
}));

import QuoteApprovalPage from '@/pages/public/QuoteApprovalPage';

const fixture = {
  token: {
    quote_number: 'ORC-2026-0042',
    status: 'active',
    expires_at: '2099-01-01T00:00:00.000Z',
    responded_at: null,
    response: null,
    signer_name: null,
  },
  quote: {
    quote_number: 'ORC-2026-0042',
    client_name: 'Cliente Teste',
    status: 'sent',
    total: 1500,
    valid_until: '2099-01-01',
  },
  items: [
    { product_name: 'Caneca', product_sku: 'SKU-1', color_name: null, size_code: null, has_personalization: false, quantity: 10, unit_price: 150, subtotal: 1500 },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/aprovar/tok-123']}>
      <Routes>
        <Route path="/aprovar/:token" element={<QuoteApprovalPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('QuoteApprovalPage — portal público /aprovar/:token', () => {
  beforeEach(() => {
    portalState.data = null;
    portalState.loading = false;
    portalState.error = null;
    portalState.notFound = false;
    portalState.reload.mockClear();
  });

  it('mostra o orçamento, os itens e as ações de aprovar/recusar', () => {
    portalState.data = fixture;
    renderPage();

    expect(screen.getAllByText(/ORC-2026-0042/).length).toBeGreaterThan(0);
    expect(screen.getByText('Caneca')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aprovar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recusar/i })).toBeInTheDocument();
  });

  it('abre o pad de assinatura ao clicar em Aprovar', () => {
    portalState.data = fixture;
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Aprovar/i }));
    expect(screen.getAllByText(/Assinatura/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Voltar/i })).toBeInTheDocument();
  });

  it('abre o motivo da recusa ao clicar em Recusar', () => {
    portalState.data = fixture;
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recusar/i }));
    expect(screen.getByPlaceholderText(/motivo da recusa/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirmar recusa/i })).toBeInTheDocument();
  });

  it('mostra comprovante quando o cliente já respondeu (sem ações)', () => {
    portalState.data = {
      ...fixture,
      token: { ...fixture.token, responded_at: '2026-01-02T10:00:00.000Z', response: 'approved', signer_name: 'Fulano' },
    };
    renderPage();

    expect(screen.getAllByText(/Orçamento aprovado/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Aprovar$/i })).not.toBeInTheDocument();
  });

  it('mostra link inválido quando o token não existe', () => {
    portalState.notFound = true;
    renderPage();

    expect(screen.getByText(/Link inválido ou expirado/i)).toBeInTheDocument();
  });
});