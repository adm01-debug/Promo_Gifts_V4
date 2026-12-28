/**
 * O lembrete manual grava orçamento, vendedor, data, tipo `manual`, título e nota.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NewFollowUpDialog } from '../NewFollowUpDialog';

const insert = vi.fn();
const select = vi.fn();

vi.mock('@/lib/db/postgrest', () => ({
  dbInvoke: (...args: unknown[]) => select(...args),
  dbInvokeSingle: (...args: unknown[]) => insert(...args),
  dbInvokeDelete: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'vendedora-1' } }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function abrir(props: { quoteId?: string; quoteNumber?: string } = {}) {
  const onOpenChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NewFollowUpDialog open onOpenChange={onOpenChange} {...props} />
    </QueryClientProvider>,
  );
  return onOpenChange;
}

beforeEach(() => {
  vi.clearAllMocks();
  insert.mockResolvedValue({ id: 'r1' });
  select.mockResolvedValue({
    records: [{ id: 'q1', quote_number: '10/26', client_company: 'ACME', client_name: null }],
  });
});

describe('NewFollowUpDialog', () => {
  it('só salva depois de escolher o orçamento e grava o lembrete manual', async () => {
    const onOpenChange = abrir();
    const salvar = screen.getByRole('button', { name: 'Criar lembrete' });
    expect(salvar).toBeDisabled();

    await screen.findByRole('option', { name: '10/26 · ACME' });
    fireEvent.change(screen.getByLabelText('Orçamento'), { target: { value: 'q1' } });
    fireEvent.change(screen.getByLabelText('Data do retorno'), {
      target: { value: '2099-03-10' },
    });
    fireEvent.change(screen.getByLabelText('Nota (opcional)'), { target: { value: ' ligar ' } });
    fireEvent.click(salvar);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(insert).toHaveBeenCalledWith({
      table: 'follow_up_reminders',
      operation: 'insert',
      data: {
        quote_id: 'q1',
        seller_id: 'vendedora-1',
        reminder_type: 'manual',
        scheduled_for: new Date('2099-03-10T09:00:00').toISOString(),
        title: 'Retornar sobre o orçamento 10/26',
        notes: 'ligar',
      },
    });
  });

  it('aberto pelo orçamento não pede para escolher e respeita o título digitado', async () => {
    abrir({ quoteId: 'q9', quoteNumber: '99/26' });
    expect(screen.queryByLabelText('Orçamento')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Cobrar amostra' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar lembrete' }));
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0]?.[0]).toMatchObject({
      data: { quote_id: 'q9', title: 'Cobrar amostra', notes: null },
    });
    expect(select).not.toHaveBeenCalled();
  });

  it('data no passado não salva', () => {
    abrir({ quoteId: 'q9' });
    fireEvent.change(screen.getByLabelText('Data do retorno'), {
      target: { value: '2000-01-01' },
    });
    expect(screen.getByRole('button', { name: 'Criar lembrete' })).toBeDisabled();
  });
});
