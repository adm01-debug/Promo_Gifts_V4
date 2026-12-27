import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PropostaComercialTailwind } from '../PropostaComercialTailwind';
import type { ProposalItem, ProposalTemplateData } from '../ProposalHtmlTemplate';

vi.mock('@/lib/quotes/proposalMockups', () => ({
  signProposalMockup: vi.fn((path: string) => Promise.resolve(`https://cdn.test/${path}`)),
}));

function data(item: Partial<ProposalItem>): ProposalTemplateData {
  return {
    quoteNumber: '1/26',
    date: '27/12/2026',
    validUntil: '15 dias',
    client: { name: 'Empresa' },
    seller: { name: 'Vendedor' },
    items: [{ name: 'Caneca', quantity: 10, unitPrice: 5, ...item }],
    subtotal: 50,
    total: 50,
  };
}

const pages = (container: HTMLElement) => container.querySelectorAll('.proposal-page').length;
const image = () => screen.queryByRole('img', { name: 'Prévia da personalização de Caneca' });

describe('proposta com mockup anexado', () => {
  it('sem mockup não ganha folha nova', () => {
    const { container } = render(<PropostaComercialTailwind data={data({})} />);
    expect(pages(container)).toBe(1);
    expect(screen.queryByTestId('proposal-mockups')).toBeNull();
  });

  it('com mockup embutido mostra a imagem numa folha própria, numerada', () => {
    const { container } = render(
      <PropostaComercialTailwind data={data({ mockupImages: ['data:image/png;base64,AAAA'] })} />,
    );
    expect(pages(container)).toBe(2);
    expect(image()).toHaveAttribute('src', 'data:image/png;base64,AAAA');
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
  });

  it('na tela assina o caminho e esconde a imagem que não abre', async () => {
    render(<PropostaComercialTailwind data={data({ mockupPaths: ['u1/a.png'] })} />);
    const img = await screen.findByRole('img', { name: 'Prévia da personalização de Caneca' });
    expect(img).toHaveAttribute('src', 'https://cdn.test/u1/a.png');
    fireEvent.error(img);
    expect(image()).toBeNull();
  });
});
