/**
 * A forma de pagamento aparece na proposta, junto do prazo.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProposalNotes } from '../ProposalNotes';
import { PROPOSAL_10015_26 } from './fixtures/proposal-10015-26';

describe('ProposalNotes — pagamento', () => {
  it('mostra a forma e o prazo', () => {
    const html = renderToStaticMarkup(
      <ProposalNotes
        data={{ ...PROPOSAL_10015_26, paymentMethod: 'boleto', paymentTerms: '14_dias' }}
      />,
    );
    expect(html).toContain('Boleto Bancário · 14 dias a partir da entrega');
  });

  it('só com a forma não inventa prazo', () => {
    const html = renderToStaticMarkup(
      <ProposalNotes
        data={{ ...PROPOSAL_10015_26, paymentMethod: 'pix_transferencia', paymentTerms: '' }}
      />,
    );
    expect(html).toContain('Transferência Bancária / Pix');
    expect(html).not.toContain('À vista / Boleto / Pix');
  });
});
