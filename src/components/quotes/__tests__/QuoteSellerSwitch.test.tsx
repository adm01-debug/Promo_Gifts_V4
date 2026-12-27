import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, auth, sucesso, erro } = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: { value: {} as Record<string, unknown> },
  sucesso: vi.fn(),
  erro: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('sonner', () => ({ toast: { success: sucesso, error: erro } }));
// O Select do Radix não abre em jsdom; aqui basta escolher uma opção.
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string;
    onValueChange: (v: string) => void;
    children: React.ReactNode;
  }) => (
    <select aria-label="novo" value={value} onChange={(e) => onValueChange(e.target.value)}>
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));

import { QuoteSellerSwitch } from '../QuoteSellerSwitch';

const coordenador = { user: { id: 'coord' }, isAdmin: false, roles: ['coordenador'] };
const onTrocado = vi.fn();
const monta = (sellerId = 'ana') =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <QuoteSellerSwitch quote={{ id: 'q1', seller_id: sellerId }} onTrocado={onTrocado} />
    </QueryClientProvider>,
  );

describe('troca de vendedor do orçamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.value = coordenador;
    rpc.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'quote_vendedores'
          ? {
              data: [
                { user_id: 'ana', nome: 'Ana', ativo: true },
                { user_id: 'beto', nome: 'Beto', ativo: true },
                { user_id: 'caio', nome: 'Caio', ativo: false },
              ],
              error: null,
            }
          : { data: null, error: null },
      ),
    );
  });

  it('coordenador passa o orçamento de outro para um vendedor ativo', async () => {
    monta();
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByText(/somente leitura/)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Caio' })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('novo'), 'beto');
    await userEvent.click(screen.getByTestId('quote-seller-switch-confirm'));
    await waitFor(() => expect(onTrocado).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith('quote_trocar_vendedor', {
      p_quote_id: 'q1',
      p_vendedor: 'beto',
    });
  });

  it('recusa do banco vira aviso, sem fingir sucesso', async () => {
    monta();
    await screen.findByText('Ana');
    rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'desativado' } });
    await userEvent.selectOptions(screen.getByLabelText('novo'), 'beto');
    await userEvent.click(screen.getByTestId('quote-seller-switch-confirm'));
    await waitFor(() => expect(erro).toHaveBeenCalled());
    expect(sucesso).not.toHaveBeenCalled();
    expect(onTrocado).not.toHaveBeenCalled();
  });

  it.each([
    ['vendedor', { user: { id: 'ana' }, isAdmin: false, roles: ['vendedor'] }, 'ana'],
    ['coordenador no próprio orçamento', coordenador, 'coord'],
  ])('%s não vê a troca nem consulta a lista', (_, quem, dono) => {
    auth.value = quem;
    monta(dono);
    expect(screen.queryByTestId('quote-seller-switch')).not.toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
  });
});
