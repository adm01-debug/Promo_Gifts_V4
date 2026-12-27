import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { FooterSection } from '../ProposalSections';
import type { ProposalTemplateData } from '../ProposalHtmlTemplate';

const dados = (email?: string): ProposalTemplateData => ({
  quoteNumber: 'ORC-1',
  date: '',
  validUntil: '',
  client: { name: 'Cliente' },
  seller: { name: 'Vendedora', email },
  items: [],
  subtotal: 0,
  total: 0,
});

describe('rodapé da proposta', () => {
  it('mostra o e-mail do vendedor', () => {
    render(<FooterSection data={dados('vendedora@promobrindes.com.br')} />);
    expect(screen.getByText('vendedora@promobrindes.com.br')).toBeInTheDocument();
    expect(screen.queryByText('adm01@promobrindes.com.br')).not.toBeInTheDocument();
  });

  it('sem e-mail do vendedor, mostra o endereço fixo da empresa', () => {
    render(<FooterSection data={dados()} />);
    expect(screen.getByText('adm01@promobrindes.com.br')).toBeInTheDocument();
  });
});
