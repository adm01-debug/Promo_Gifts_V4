import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductsTable } from '../ProposalSections';

describe('visualização da proposta: linha do produto', () => {
  it('mostra uma faixa por gravação, sem o rótulo antigo, e mantém a cor', () => {
    const { container } = render(
      <ProductsTable
        items={[
          {
            name: 'Garrafa',
            quantity: 10,
            unitPrice: 20,
            color: 'Azul',
            personalizations: [
              { technique_name: 'Laser', colors_count: 1 },
              { technique_name: 'Serigrafia', colors_count: 2 },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText(/^Laser/)).toBeInTheDocument();
    expect(screen.getByText(/^Serigrafia/)).toBeInTheDocument();
    expect(screen.getByText(/Cor: Azul/)).toBeInTheDocument();
    expect(container).not.toHaveTextContent('Gravação:');
  });
});
