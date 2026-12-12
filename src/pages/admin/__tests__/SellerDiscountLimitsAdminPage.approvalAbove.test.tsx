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

const { upsertMock, limitRow } = vi.hoisted(() => ({
  upsertMock: vi.fn(),
  limitRow: {
    user_id: 'u-1',
    max_discount_percent: 100,
    approval_required_above: 10 as number | null,
    notes: null as string | null,
  },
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
          select: () => ({ in: () => Promise.resolve({ data: [limitRow], error: null }) }),
          upsert: upsertMock.mockResolvedValue({ error: null }),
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
    limitRow.approval_required_above = 10;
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
});
