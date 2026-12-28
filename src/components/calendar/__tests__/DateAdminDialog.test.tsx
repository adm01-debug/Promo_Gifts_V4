import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DateAdminDialog } from '../date-admin/DateAdminDialog';

const db = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  readError: null as { message: string } | null,
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const row = {
        id: 'd1',
        name: 'Natal',
        slug: 'natal',
        date_day: 25,
        date_month: 12,
        is_fixed_date: true,
        is_active: true,
      };
      const write = () => {
        const b = {
          eq: () => b,
          select: () => Promise.resolve({ data: [{ id: 'd1' }], error: null }),
        };
        return b;
      };
      const read = {
        order: () => read,
        returns: () => Promise.resolve({ data: db.readError ? null : [row], error: db.readError }),
      };
      return {
        select: () => read,
        insert: (payload: unknown) => (db.insert(payload), write()),
        update: (payload: unknown) => (db.update(payload), write()),
        delete: () => (db.remove(), write()),
      };
    },
  },
}));

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DateAdminDialog />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Gerenciar datas' }));
}

describe('DateAdminDialog', () => {
  beforeEach(() => {
    db.readError = null;
    vi.clearAllMocks();
  });

  it('cria uma data com o identificador tirado do nome', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Nova data' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Dia do Cliente' } });
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(db.insert).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'dia-do-cliente', date_day: 15, date_month: 9 }),
      ),
    );
  });

  it('desativa em vez de excluir', async () => {
    open();
    fireEvent.click(await screen.findByRole('switch', { name: 'Ativa: Natal' }));

    await waitFor(() =>
      expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ is_active: false })),
    );
    expect(screen.queryByRole('button', { name: /excluir/i })).toBeNull();
    expect(db.remove).not.toHaveBeenCalled();
  });

  it('falha de leitura mostra erro com nova tentativa', async () => {
    db.readError = { message: 'sem rede' };
    open();

    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
    expect(screen.queryByText('Nenhuma data cadastrada.')).toBeNull();
  });
});
