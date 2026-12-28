import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { proposalEngravingLines } from '@/lib/quotes/personalizationSummary';
import { ProposalProductTable } from '../proposal/ProposalProductTable';
import { ProductRow } from '../ProposalSections';

const item = { name: 'Garrafa', quantity: 100, unitPrice: 21.5, engravingIncluded: true };

describe('proposta com gravação do fornecedor', () => {
  it('diz "Gravação inclusa" no PDF e na tela, sem nome de fornecedor', () => {
    expect(proposalEngravingLines(item)).toEqual(['Gravação inclusa']);
    expect(proposalEngravingLines({ personalizations: [] })).toEqual([]);

    const pdf = render(<ProposalProductTable items={[item]} />);
    expect(screen.getByText('Gravação inclusa')).toBeInTheDocument();
    pdf.unmount();

    render(
      <table>
        <tbody>
          <ProductRow item={item} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('Gravação inclusa')).toBeInTheDocument();
  });
});
