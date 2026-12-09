import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuoteIssuerCompanySelect } from '../QuoteIssuerCompanySelect';

// Dados de teste (não são empresas reais da Promo).
const COMPANIES = [
  { id: 'a', legal_name: 'Empresa Teste A Ltda', cnpj: '12345678000195' },
  {
    id: 'b',
    legal_name: 'Empresa Teste B Ltda',
    cnpj: '98765432000110',
    archived_at: '2026-01-01',
  },
];

describe('QuoteIssuerCompanySelect (DD-133)', () => {
  it('cadastro vazio: avisa que a proposta sai sem CNPJ', () => {
    render(<QuoteIssuerCompanySelect companies={[]} selectedId={null} onChange={vi.fn()} />);
    expect(screen.getByText(/Nenhuma empresa cadastrada/i)).toBeInTheDocument();
    expect(screen.getByText(/sem CNPJ e sem razão social/i)).toBeInTheDocument();
  });

  it('carregando: não afirma que o cadastro está vazio', () => {
    render(
      <QuoteIssuerCompanySelect companies={[]} selectedId={null} isLoading onChange={vi.fn()} />,
    );
    expect(screen.getByText(/Carregando empresas/i)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma empresa cadastrada/i)).not.toBeInTheDocument();
  });

  it('sem escolha: mostra "Não escolhida" e o aviso de rodapé sem CNPJ', () => {
    render(<QuoteIssuerCompanySelect companies={COMPANIES} selectedId={null} onChange={vi.fn()} />);
    expect(screen.getByText(/Não escolhida \(proposta sem CNPJ\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Sem empresa escolhida, a proposta sai sem CNPJ/i)).toBeInTheDocument();
  });

  it('com escolha: mostra a empresa com CNPJ formatado', () => {
    render(<QuoteIssuerCompanySelect companies={COMPANIES} selectedId="a" onChange={vi.fn()} />);
    expect(screen.getByText(/Empresa Teste A Ltda — 12\.345\.678\/0001-95/)).toBeInTheDocument();
    expect(screen.queryByText(/Sem empresa escolhida/i)).not.toBeInTheDocument();
  });
});
