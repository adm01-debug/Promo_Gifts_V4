import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const tela = vi.hoisted(() => ({ props: vi.fn() }));

vi.mock('../EnviarAoClienteDialog', () => ({
  EnviarAoClienteDialog: (props: Record<string, unknown>) => {
    tela.props(props);
    return <div data-testid="tela-envio" />;
  },
}));
vi.mock('@/pages/quotes/quote-view/useQuoteViewData', () => ({
  useQuoteViewData: () => ({ proposalData: null, issuerCompany: { isLoading: false } }),
}));
vi.mock('@/utils/proposalPdfReactGenerator', () => ({ generateProposalPDFv2: vi.fn() }));
vi.mock('@/components/quotes/QuoteCancelDialog', () => ({
  QuoteCancelDialog: () => null,
  QuoteCancelMenuItem: () => null,
}));
vi.mock('@/components/quotes/QuoteHistoryPanel', () => ({ QuoteHistoryPanel: () => null }));

import { QuoteViewActionsMenu } from '@/components/quotes/QuoteViewActionsMenu';

function abrirMenu(status: 'draft' | 'sent') {
  const quote = {
    id: 'orc-1',
    quote_number: '10001/27',
    client_id: 'emp-1',
    contact_id: 'cont-1',
    status,
  };
  render(
    <MemoryRouter>
      <QuoteViewActionsMenu
        quote={quote as Parameters<typeof QuoteViewActionsMenu>[0]['quote']}
        quoteId="orc-1"
        setQuote={vi.fn()}
        logQuoteHistory={vi.fn()}
        duplicateQuote={vi.fn()}
        deleteQuote={vi.fn()}
        onDeleteRequest={vi.fn()}
      />
    </MemoryRouter>,
  );
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Mais opções' }), {
    button: 0,
    ctrlKey: false,
  });
}

describe('orçamento: Enviar ao cliente', () => {
  it('abre a mesma tela, com a empresa e o contato do orçamento e o PDF como arquivo', () => {
    abrirMenu('sent');
    fireEvent.click(screen.getByTestId('quote-actions-enviar-cliente'));
    expect(screen.getByTestId('tela-envio')).toBeInTheDocument();
    expect(tela.props).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tipo: 'orcamento',
        materialId: 'orc-1',
        empresaInicial: 'emp-1',
        contatoInicial: 'cont-1',
        empresaFixa: true,
        aguarde: 'Carregando o orçamento…',
      }),
    );
  });

  it('rascunho não tem envio', () => {
    abrirMenu('draft');
    expect(screen.queryByTestId('quote-actions-enviar-cliente')).toBeNull();
  });
});
