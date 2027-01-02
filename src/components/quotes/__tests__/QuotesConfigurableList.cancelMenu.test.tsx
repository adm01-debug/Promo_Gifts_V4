/**
 * Menu da lista de orçamentos: só cancela, nunca exclui; some onde o status não deixa.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QuotesConfigurableList } from '@/components/quotes/QuotesConfigurableList';
import type { Quote } from '@/hooks/quotes';

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuItem: ({
    children,
    onClick,
    ...rest
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" onClick={onClick} {...rest}>
      {children}
    </button>
  ),
}));

function renderList(status: Quote['status']) {
  const onDelete = vi.fn();
  const quote = { id: 'q1', quote_number: 'ORC-1', status, total: 10 } as Quote;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <TooltipProvider>
          <QuotesConfigurableList
            quotes={[quote]}
            onDelete={onDelete}
            onBulkDelete={vi.fn()}
            onDuplicate={vi.fn()}
          />
        </TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return onDelete;
}

describe('menu da lista — cancelar em vez de excluir', () => {
  it.each([
    'draft',
    'pending',
    'pending_approval',
    'sent',
    'viewed',
    'rejected',
    'expired',
  ] as const)('%s: oferece "Cancelar orçamento" e nenhum "Excluir"', (status) => {
    const onDelete = renderList(status);
    fireEvent.click(screen.getByTestId('quote-row-menu-cancel-q1'));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('q1');
    expect(screen.queryByText(/excluir|apagar/i)).not.toBeInTheDocument();
  });

  it.each(['approved', 'converted', 'cancelled'] as const)(
    '%s: não oferece cancelar nem excluir',
    (status) => {
      renderList(status);
      expect(screen.getByTestId('quote-row-menu-view-q1')).toBeInTheDocument();
      expect(screen.queryByTestId('quote-row-menu-cancel-q1')).not.toBeInTheDocument();
      expect(screen.queryByText(/excluir|apagar/i)).not.toBeInTheDocument();
    },
  );
});
