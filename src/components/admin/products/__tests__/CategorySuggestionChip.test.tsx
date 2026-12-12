import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ suggestion: vi.fn() }));
vi.mock('@/hooks/products/useCategorySuggestion', () => ({
  useCategorySuggestion: (name: string) => h.suggestion(name),
}));

import { CategorySuggestionChip } from '../CategorySuggestionChip';

const suggestion = {
  categoryId: 'c-copo',
  slug: 'porta-copo-cortica',
  label: 'Bar › Porta-copos › Cortiça',
  origin: 'porta_copo' as const,
  confidence: 'alta' as const,
  details: ['material: CORTICA'],
};

function renderChip(props: Partial<{ currentCategoryId: string; onApply: (id: string) => void }> = {}) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <CategorySuggestionChip
        productName="Porta Copo Cortiça"
        currentCategoryId={props.currentCategoryId ?? 'c-copos'}
        onApply={props.onApply ?? vi.fn()}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => h.suggestion.mockReset());

describe('CategorySuggestionChip', () => {
  it('mostra a sugestão e só preenche a categoria ao clicar em Aplicar', async () => {
    h.suggestion.mockReturnValue({ data: suggestion, isFetching: false, isError: false, refetch: vi.fn() });
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderChip({ onApply });
    expect(screen.getByTestId('category-suggestion')).toHaveTextContent('Bar › Porta-copos › Cortiça');
    expect(screen.getByTestId('category-suggestion-details')).toHaveTextContent('material: CORTICA');
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Aplicar/ }));
    expect(onApply).toHaveBeenCalledWith('c-copo');
  });

  it('some quando a sugestão é a categoria atual', () => {
    h.suggestion.mockReturnValue({ data: suggestion, isFetching: false, isError: false, refetch: vi.fn() });
    renderChip({ currentCategoryId: 'c-copo' });
    expect(screen.queryByTestId('category-suggestion')).not.toBeInTheDocument();
  });

  it('some quando não há sugestão', () => {
    h.suggestion.mockReturnValue({ data: null, isFetching: false, isError: false, refetch: vi.fn() });
    renderChip();
    expect(screen.queryByTestId('category-suggestion')).not.toBeInTheDocument();
  });

  it('avisa confiança baixa', () => {
    h.suggestion.mockReturnValue({
      data: { ...suggestion, confidence: 'baixa' },
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderChip();
    expect(screen.getByTestId('category-suggestion-low')).toBeInTheDocument();
  });

  it('carregando mostra o esqueleto; erro mostra tentar de novo', () => {
    h.suggestion.mockReturnValue({ data: undefined, isFetching: true, isError: false, refetch: vi.fn() });
    const { unmount } = renderChip();
    expect(screen.getByTestId('category-suggestion-loading')).toBeInTheDocument();
    unmount();
    h.suggestion.mockReturnValue({ data: undefined, isFetching: false, isError: true, refetch: vi.fn() });
    renderChip();
    expect(screen.getByTestId('category-suggestion-error')).toBeInTheDocument();
  });
});
