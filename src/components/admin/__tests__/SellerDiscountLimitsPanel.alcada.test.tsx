import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SellerDiscountLimitsPanel } from '../SellerDiscountLimitsPanel';

// L95: o painel passa a gravar o teto em reais (approval_required_above_amount).
const upsert = vi.hoisted(() => vi.fn(() => Promise.resolve({ error: null })));
const limit = vi.hoisted(() => ({
  current: {
    user_id: 'u1',
    max_discount_percent: 5,
    approval_required_above_amount: null as number | null,
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'admin1' } } }) },
    from: (table: string) => {
      if (table === 'user_roles') {
        return {
          select: () => ({ eq: () => Promise.resolve({ data: [{ user_id: 'u1' }], error: null }) }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  {
                    user_id: 'u1',
                    full_name: 'Vendedor Um',
                    email: 'v1@promo.test',
                    role: 'vendedor',
                  },
                ],
                error: null,
              }),
          }),
        };
      }
      return {
        select: () => ({ in: () => Promise.resolve({ data: [limit.current], error: null }) }),
        upsert,
      };
    },
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SellerDiscountLimitsPanel />
    </QueryClientProvider>,
  );
}

describe('SellerDiscountLimitsPanel — alçada por valor (L95)', () => {
  beforeEach(() => {
    upsert.mockClear();
    limit.current = {
      user_id: 'u1',
      max_discount_percent: 5,
      approval_required_above_amount: null,
    };
  });

  it('mostra o campo de teto em reais vazio quando não há alçada configurada', async () => {
    renderPanel();
    const input = await screen.findByLabelText('Alçada em reais de Vendedor Um');
    expect((input as HTMLInputElement).value).toBe('');
    expect((input as HTMLInputElement).placeholder).toBe('sem teto');
  });

  it('grava null quando o campo fica vazio', async () => {
    limit.current = { user_id: 'u1', max_discount_percent: 5, approval_required_above_amount: 500 };
    renderPanel();
    const input = await screen.findByLabelText('Alçada em reais de Vendedor Um');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar/i }));
    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert.mock.calls[0][0]).toMatchObject({
      user_id: 'u1',
      max_discount_percent: 5,
      approval_required_above_amount: null,
    });
  });

  it('grava o valor digitado em reais', async () => {
    renderPanel();
    const input = await screen.findByLabelText('Alçada em reais de Vendedor Um');
    fireEvent.change(input, { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar/i }));
    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert.mock.calls[0][0]).toMatchObject({ approval_required_above_amount: 250 });
  });
});
