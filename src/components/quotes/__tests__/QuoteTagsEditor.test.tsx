import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuoteTagsEditor } from '../QuoteTagsEditor';

const ler = vi.hoisted(() => vi.fn());
const gravar = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ single: ler }) }),
      update: (valores: unknown) => ({ eq: () => ({ select: () => gravar(valores) }) }),
    }),
  },
}));

const montar = (status = 'draft') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QuoteTagsEditor quoteId="q1" status={status} />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  ler.mockResolvedValue({ data: { tags: ['feira'] }, error: null });
  gravar.mockResolvedValue({ data: [{ id: 'q1' }], error: null });
});

describe('QuoteTagsEditor', () => {
  it('mostra as etiquetas e grava a nova junto das que já existiam', async () => {
    montar();
    await screen.findByText('feira');

    fireEvent.change(screen.getByLabelText('Nova etiqueta'), { target: { value: 'urgente' } });
    fireEvent.click(screen.getByRole('button', { name: 'Incluir' }));

    await waitFor(() => expect(gravar).toHaveBeenCalledWith({ tags: ['feira', 'urgente'] }));
  });

  it('tira uma etiqueta', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar etiqueta feira' }));
    await waitFor(() => expect(gravar).toHaveBeenCalledWith({ tags: [] }));
  });

  it('orçamento aprovado fica só para leitura', async () => {
    montar('approved');
    await screen.findByText('feira');
    expect(screen.queryByLabelText('Nova etiqueta')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tirar etiqueta feira' })).not.toBeInTheDocument();
  });
});
