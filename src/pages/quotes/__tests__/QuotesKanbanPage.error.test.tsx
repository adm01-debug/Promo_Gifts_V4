/**
 * Regressão: o kanban de orçamentos precisa distinguir "falha ao carregar" de
 * "não há orçamento". Antes, a página só lia `quotes`/`isLoading` de useQuotes e
 * renderizava colunas vazias quando a consulta falhava.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const fetchQuotes = vi.fn();
let hookValue: {
  quotes: unknown[];
  isLoading: boolean;
  error: string | null;
  fetchQuotes: typeof fetchQuotes;
};

vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => hookValue,
}));
vi.mock('@/lib/crm-db', () => ({ selectCrm: vi.fn().mockResolvedValue([]) }));
vi.mock('@/components/quotes/QuoteKanbanBoard', () => ({
  QuoteKanbanBoard: () => <div data-testid="stub-board" />,
}));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

import QuotesKanbanPage from '@/pages/quotes/QuotesKanbanPage';

function renderPage() {
  return render(
    <MemoryRouter>
      <QuotesKanbanPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchQuotes.mockClear();
  hookValue = { quotes: [], isLoading: false, error: null, fetchQuotes };
});

describe('QuotesKanbanPage — estado de erro', () => {
  it('mostra estado de erro com "Tentar novamente" e esconde o board quando error != null', () => {
    hookValue = { ...hookValue, error: 'falha ao buscar orçamentos' };
    renderPage();

    expect(screen.getByTestId('quotes-kanban-error')).toBeInTheDocument();
    expect(screen.getByText('falha ao buscar orçamentos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tentar novamente/i })).toBeInTheDocument();
    expect(screen.queryByTestId('stub-board')).not.toBeInTheDocument();
  });

  it('chama fetchQuotes ao clicar em "Tentar novamente"', () => {
    hookValue = { ...hookValue, error: 'boom' };
    renderPage();

    screen.getByRole('button', { name: /Tentar novamente/i }).click();
    expect(fetchQuotes).toHaveBeenCalledTimes(1);
  });

  it('renderiza o board e nenhum estado de erro quando error === null', () => {
    renderPage();

    expect(screen.getByTestId('stub-board')).toBeInTheDocument();
    expect(screen.queryByTestId('quotes-kanban-error')).not.toBeInTheDocument();
  });
});
