import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, single } = vi.hoisted(() => ({ rpc: vi.fn(), single: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc, from: () => ({ select: () => ({ single }) }) },
}));

import { DiscountMarginAlert } from '../DiscountMarginAlert';
import { MinOrderNotice } from '@/components/quotes/MinOrderNotice';

const wrap = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );

describe('aviso de margem na aprovação', () => {
  beforeEach(() => vi.clearAllMocks());

  it('avisa quando a venda fica abaixo de 2x o custo', async () => {
    rpc.mockResolvedValue({
      data: {
        custo_disponivel: true,
        itens: 2,
        itens_sem_custo: 1,
        multiplo_do_custo: 1.8,
        margem_percentual: 44.4,
        abaixo_de_2x: true,
      },
      error: null,
    });
    wrap(<DiscountMarginAlert quoteId="q-1" />);
    const box = await screen.findByTestId('discount-margin-alert');
    expect(box).toHaveTextContent('Venda abaixo de 2x o custo');
    expect(box).toHaveTextContent('1,8x');
    expect(box).toHaveTextContent('1 de 2 itens sem custo');
  });

  it.each([
    [true, 'Venda abaixo de 2x o custo'],
    [false, 'a venda fica em 2x o custo ou mais'],
  ])('sem os números (coordenador), mostra só o aviso: abaixo=%s', async (abaixo, texto) => {
    rpc.mockResolvedValue({
      data: {
        custo_disponivel: true,
        itens: 1,
        itens_sem_custo: 0,
        multiplo_do_custo: null,
        margem_percentual: null,
        abaixo_de_2x: abaixo,
      },
      error: null,
    });
    wrap(<DiscountMarginAlert quoteId="q-1" />);
    const box = await screen.findByTestId('discount-margin-alert');
    expect(box).toHaveTextContent(texto);
    expect(box).not.toHaveTextContent(/margem de|0x/);
  });

  it('falha na conta não vira "margem ok"', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    wrap(<DiscountMarginAlert quoteId="q-1" />);
    expect(await screen.findByText(/Não foi possível calcular a margem/)).toBeInTheDocument();
  });
});

describe('aviso de pedido mínimo', () => {
  const rules = (mode: string) =>
    single.mockResolvedValue({
      data: { default_discount_percent: 10, min_order_value: 3500, min_order_mode: mode },
      error: null,
    });

  it('mostra quanto falta e só fala em liberação no modo bloquear', async () => {
    rules('bloquear');
    wrap(<MinOrderNotice value={3000} />);
    const n = await screen.findByTestId('min-order-notice');
    expect(n).toHaveTextContent(/R\$\s500,00/);
    expect(n).toHaveTextContent('peça a liberação');
  });

  it('no mínimo exato não avisa', async () => {
    rules('avisar');
    wrap(<MinOrderNotice value={3500} />);
    await vi.waitFor(() => expect(single).toHaveBeenCalled());
    expect(screen.queryByTestId('min-order-notice')).toBeNull();
  });
});
