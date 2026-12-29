import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProposalItem, ProposalTemplateData } from '../../ProposalHtmlTemplate';
import { ProposalProductTable } from '../ProposalProductTable';
import { ProposalTotals } from '../ProposalTotals';

const catalog: ProposalItem = { name: 'Caneta', sku: 'CN1', quantity: 10, unitPrice: 3 };
const pending: ProposalItem = {
  name: 'Caixa de teste',
  sku: 'IT-000001',
  quantity: 5,
  unitPrice: 0,
  priceOnRequest: true,
};

const data = (items: ProposalItem[], total: number): ProposalTemplateData => ({
  quoteNumber: '1/26',
  date: '',
  validUntil: '',
  client: { name: 'Cliente' },
  seller: { name: 'Vendedor' },
  items,
  subtotal: total,
  total,
});

const text = (container: HTMLElement) => (container.textContent ?? '').replace(/\s/g, ' ');

describe('proposta com item em confirmação', () => {
  it('escreve "valor em confirmação" no lugar do preço, nunca zero', () => {
    const { container } = render(<ProposalProductTable items={[catalog, pending]} />);
    expect(screen.getAllByText('valor em confirmação')).toHaveLength(2);
    expect(text(container)).not.toContain('R$ 0,00');
    expect(text(container)).toContain('R$ 30,00');
    expect(text(container)).not.toMatch(/fora do cat|fornecedor|custo/i);
  });

  it('avisa ao lado do total quando parte está em confirmação', () => {
    const { container } = render(<ProposalTotals data={data([catalog, pending], 30)} />);
    expect(screen.getByText('sem o item em confirmação')).toBeInTheDocument();
    expect(text(container)).toContain('R$ 30,00');
  });

  it('com tudo em confirmação não mostra total zerado', () => {
    const { container } = render(<ProposalTotals data={data([pending], 0)} />);
    expect(screen.getAllByText('valor em confirmação')).toHaveLength(2);
    expect(text(container)).not.toContain('R$ 0,00');
    expect(screen.queryByText(/sem o item/)).toBeNull();
  });

  it('sem item em confirmação nada muda', () => {
    render(<ProposalTotals data={data([catalog], 30)} />);
    expect(screen.queryByText(/confirmação/)).toBeNull();
  });
});
