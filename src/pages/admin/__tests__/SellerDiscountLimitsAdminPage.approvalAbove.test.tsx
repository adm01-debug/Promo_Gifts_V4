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

const { upsertMock, regraGeral, limitRow } = vi.hoisted(() => ({
  upsertMock: vi.fn(),
  /** `null` = banco sem a migration 20270103100000. */
  regraGeral: { atual: null as Record<string, unknown> | null },
  limitRow: {
    user_id: 'u-1',
    max_discount_percent: 100,
    approval_required_above: 10 as number | null,
    approval_required_above_amount: null as number | null,
    notes: null as string | null,
  } as Record<string, unknown>,
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, rolesLoaded: true }),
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
          select: (colunas: string) => ({
            in: () =>
              Promise.resolve(
                colunas.includes('uses_default') && !('uses_default' in limitRow)
                  ? { data: null, error: { code: '42703', message: 'column does not exist' } }
                  : { data: [limitRow], error: null },
              ),
          }),
          upsert: upsertMock.mockResolvedValue({ error: null }),
        };
      if (table === 'quote_commercial_rules')
        return {
          select: () => ({
            single: () =>
              Promise.resolve(
                regraGeral.atual
                  ? { data: regraGeral.atual, error: null }
                  : { data: null, error: { code: 'PGRST205', message: 'table not found' } },
              ),
          }),
        };
      // discount_approval_requests (impacto) e outros: vazio.
      return { select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) };
    },
  },
}));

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
    regraGeral.atual = null;
    delete limitRow.uses_default;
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

  it('sem a regra geral no banco: lista carrega, salva sem uses_default e não oferece o padrão', async () => {
    renderPage();
    const field = await screen.findByLabelText(/Alçada máxima de desconto/);
    expect(screen.queryByRole('button', { name: /Usar padrão/ })).toBeNull();
    fireEvent.change(field, { target: { value: '25' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Salvar/ })[0]);
    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).not.toHaveProperty('uses_default');
  });

  it('com a regra geral no banco: "Usar padrão" grava uses_default', async () => {
    regraGeral.atual = {
      default_discount_percent: 10,
      min_order_value: 3500,
      min_order_mode: 'avisar',
    };
    limitRow.uses_default = false;
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Usar padrão/ }));
    await waitFor(() => expect(upsertMock).toHaveBeenCalled());
    expect(upsertMock.mock.calls[0][0]).toMatchObject({ user_id: 'u-1', uses_default: true });
  });
});
