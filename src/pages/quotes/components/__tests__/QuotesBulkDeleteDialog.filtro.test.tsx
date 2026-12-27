/**
 * A contagem usa a lista completa: protegido escondido pelo filtro não entra como apagável.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuotesBulkDeleteDialog } from '../QuotesBulkDeleteDialog';
import type { Quote } from '@/hooks/quotes/quoteTypes';

const quote = (id: string, status: Quote['status']): Quote => ({
  id,
  quote_number: id.toUpperCase(),
  status,
  subtotal: 0,
  discount_percent: 0,
  discount_amount: 0,
  total: 0,
});

describe('QuotesBulkDeleteDialog', () => {
  it('conta o aprovado selecionado como ignorado', () => {
    render(
      <QuotesBulkDeleteDialog
        bulkDeleteIds={['a', 'b']}
        isBulkDeleting={false}
        bulkDeleteProgress={{ done: 0, total: 0 }}
        cancelBulkDelete={vi.fn()}
        handleBulkDelete={vi.fn()}
        quotes={[quote('a', 'draft'), quote('b', 'approved')]}
      />,
    );

    expect(screen.getByTestId('quotes-bulk-delete-confirm')).toHaveTextContent('Excluir 1');
    expect(screen.getByTestId('quotes-bulk-delete-skipped-warning')).toHaveTextContent(
      '1 ignorado',
    );
  });
});
