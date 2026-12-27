import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PriceReasons } from '../PriceReasons';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

const montar = (reasons: string[]) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PriceReasons reasons={reasons} quoteId="q1" />
    </QueryClientProvider>,
  );

describe('PriceReasons', () => {
  beforeEach(() => rpc.mockReset());

  it('mostra o que foi escrito ao lado do catálogo', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          item_id: 'i1',
          nome_escrito: 'Garrafa premium',
          codigo_escrito: 'X9',
          nome_catalogo: 'Caneca de plástico',
          codigo_catalogo: '100',
        },
        {
          item_id: 'i2',
          nome_escrito: 'Peça especial',
          codigo_escrito: null,
          nome_catalogo: null,
          codigo_catalogo: null,
        },
      ],
      error: null,
    });
    montar(['item_diferente_do_catalogo', 'item_manual']);
    const tabela = await screen.findByTestId('approval-items-to-check');
    expect(tabela).toHaveTextContent('Garrafa premiumX9Caneca de plástico100');
    expect(tabela).toHaveTextContent('Peça especialNão está no catálogo');
    expect(rpc).toHaveBeenCalledWith('fn_quote_itens_a_conferir', { p_quote_id: 'q1' });
  });

  it('motivo de gravação não consulta itens', () => {
    montar(['gravacao_sem_custo']);
    expect(screen.getByTestId('approval-price-reasons')).toHaveTextContent('Gravação sem custo');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('falha ao comparar avisa quem decide', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    montar(['item_manual']);
    expect(await screen.findByText(/Abra o orçamento antes de decidir/)).toBeInTheDocument();
  });

  it('sem motivo não ocupa espaço', () => {
    const { container } = montar([]);
    expect(container).toBeEmptyDOMElement();
  });
});
