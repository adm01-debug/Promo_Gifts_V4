/**
 * P0 #56 — a tela de admin precisa governar as DUAS alçadas.
 *
 * `approval_required_above` existia na tabela e era lido por nenhum lugar do app,
 * e esta tela também não o exibia: a alçada máxima ficava ingovernável pela UI.
 * Cobre: o campo aparece com o valor do banco, é salvo junto com o limite e é
 * enviado como null quando deixado em branco.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type React from 'react';

const { upsertMock, rulesUpdateMock, rulesUpdateRows, limitRow } = vi.hoisted(() => ({
  upsertMock: vi.fn(),
  rulesUpdateMock: vi.fn(),
  rulesUpdateRows: [] as { singleton: boolean }[],
  limitRow: {
    user_id: 'u-1',
    max_discount_percent: 100,
    approval_required_above: 10 as number | null,
    approval_required_above_amount: null as number | null,
    notes: null as string | null,
    uses_default: false,
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, isSupervisorOrAbove: true, rolesLoaded: true }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin-1' } } }) },
    from: (table: string) => {
      if (table === 'user_roles')
        return {
          select: () => ({
            eq: () => Promise.resolve({ data: [{ user_id: 'u-1' }], error: null }),
          }),
        };
      if (table === 'profiles')
        return {
          select: () => ({
            in: () => ({
              eq: () => ({
                order: () =>
                  Promise.resolve({
                    data: [{ user_id: 'u-1', full_name: 'Vendedor Um', email: 'v@x.com' }],
                    error: null,
                  }),
              }),
            }),
          }),
        };
      if (table === 'seller_discount_limits')
        return {
          select: () => ({ in: () => Promise.resolve({ data: [limitRow], error: null }) }),
          upsert: upsertMock.mockResolvedValue({ error: null }),
        };
      if (table === 'quote_commercial_rules')
        return {
          select: () => ({
            single: () =>
              Promise.resolve({
                data: {
                  default_discount_percent: 10,
                  min_order_value: 3500,
                  min_order_mode: 'avisar',
                },
                error: null,
              }),
          }),
          update: (patch: unknown) => {
            rulesUpdateMock(patch);
            return {
              eq: () => ({ select: () => Promise.resolve({ data: rulesUpdateRows, error: null }) }),
            };
          },
        };
      // discount_approval_requests (impacto) e outros: vazio.
      return { select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) };
    },
  },
}));

import { toast } from 'sonner';
import SellerDiscountLimitsAdminPage from '../SellerDiscountLimitsAdminPage';

const renderPage = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <SellerDiscountLimitsAdminPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
};

describe('SellerDiscountLimitsAdminPage — alçada máxima (P0 #56)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitRow.approval_required_above = 10;
    limitRow.approval_required_above_amount = null;
  });

  it('mostra o campo de alçada máxima com o valor gravado no banco', async () => {
    renderPage();
    const field = await screen.findByLabelText(/Alçada máxima de desconto/);
    expect((field as HTMLInputElement).value).toBe('10');
    // O limite de aprovação continua sendo exibido separadamente.
    expect((screen.getByLabelText(/Limite máximo de desconto/) as HTMLInputElement).value).toBe(
      '100',
    );
  });

  it('salva a alçada máxima junto com o limite', async () => {
    renderPage();
    const field = await screen.findByLabelText(/Alçada máxima de desconto/);
    fireEvent.change(field, { target: { value: '25' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Salvar/ })[0]);

    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({
      user_id: 'u-1',
      max_discount_percent: 100,
      approval_required_above: 25,
    });
  });

  it('envia approval_required_above = null quando o campo é esvaziado', async () => {
    renderPage();
    const field = await screen.findByLabelText(/Alçada máxima de desconto/);
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Salvar/ })[0]);

    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({ approval_required_above: null });
  });

  it('mostra a alçada em reais com o valor gravado no banco', async () => {
    limitRow.approval_required_above_amount = 500;
    renderPage();
    const field = await screen.findByLabelText(/reais/);
    expect((field as HTMLInputElement).value).toBe('500');
  });

  it('salva a alçada em reais junto com o limite percentual', async () => {
    renderPage();
    const field = await screen.findByLabelText(/reais/);
    fireEvent.change(field, { target: { value: '250' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Salvar/ })[0]);

    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({
      user_id: 'u-1',
      approval_required_above: 10,
      approval_required_above_amount: 250,
    });
  });

  it('envia approval_required_above_amount = null quando o campo em reais é esvaziado', async () => {
    limitRow.approval_required_above_amount = 900;
    renderPage();
    const field = await screen.findByLabelText(/reais/);
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Salvar/ })[0]);

    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({ approval_required_above_amount: null });
  });
});

describe('SellerDiscountLimitsAdminPage — desconto padrão e exceção', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limitRow.uses_default = false;
    rulesUpdateRows.length = 0;
  });

  it('volta o vendedor com exceção ao padrão geral', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Usar padrão' }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({ user_id: 'u-1', uses_default: true });
  });

  it('quem segue o padrão: mudar o percentual cria exceção, mudar só a nota não', async () => {
    limitRow.uses_default = true;
    renderPage();
    const pct = await screen.findByLabelText(/Limite máximo de desconto/);
    expect(screen.queryByRole('button', { name: 'Usar padrão' })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Observações internas/), {
      target: { value: 'nota' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalledTimes(1));
    expect(upsertMock.mock.calls[0][0]).toMatchObject({ uses_default: true });

    fireEvent.change(pct, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalledTimes(2));
    expect(upsertMock.mock.calls[1][0]).toMatchObject({
      uses_default: false,
      max_discount_percent: 7,
    });
  });

  it('salva o pedido mínimo e avisa quando o banco não aceita', async () => {
    renderPage();
    const min = await screen.findByLabelText('Pedido mínimo (R$)');
    await waitFor(() => expect((min as HTMLInputElement).value).toBe('3500'));
    fireEvent.change(min, { target: { value: '4000' } });
    fireEvent.click(screen.getByRole('button', { name: /Atualizar regras/ }));
    await waitFor(() =>
      expect(rulesUpdateMock).toHaveBeenCalledWith({
        default_discount_percent: 10,
        min_order_value: 4000,
        min_order_mode: 'avisar',
      }),
    );
    // zero linhas = RLS negou: nada de "salvo"
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Coordenador Comercial')),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
