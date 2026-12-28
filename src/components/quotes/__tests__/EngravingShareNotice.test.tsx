import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EngravingShareNotice } from '../EngravingShareNotice';

const item = (total_cost: number) => ({
  product_id: 'p1',
  product_name: 'Caneta',
  quantity: 10,
  unit_price: 10,
  personalizations: [{ technique_id: 't', total_cost }],
});

describe('EngravingShareNotice', () => {
  it('avisa acima de 50% e fica calado no limite', () => {
    const { rerender } = render(<EngravingShareNotice item={item(50)} />);
    expect(screen.queryByTestId('engraving-share-notice')).not.toBeInTheDocument();

    rerender(<EngravingShareNotice item={item(80)} />);
    expect(screen.getByTestId('engraving-share-notice')).toHaveTextContent(
      'A gravação é 80% do valor do item.',
    );
  });

  it('não existe na proposta que o cliente recebe', () => {
    for (const arquivo of [
      'src/components/pdf/PropostaComercialTailwind.tsx',
      'src/components/pdf/ProposalHtmlTemplate.tsx',
      'src/components/pdf/proposal/ProposalProductTable.tsx',
    ]) {
      expect(readFileSync(arquivo, 'utf8')).not.toMatch(/engravingShare|EngravingShare/);
    }
  });
});
