/**
 * Sugestões por IA no orçamento: nada é chamado sem o vendedor pedir, e adicionar passa
 * pelo mesmo produto do "Adicionar produto".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QuoteAiSuggestions } from '../QuoteAiSuggestions';

const h = vi.hoisted(() => ({ fetchProducts: vi.fn(), search: vi.fn() }));

vi.mock('@/lib/external-db', () => ({ fetchPromobrindProducts: h.fetchProducts }));
vi.mock('@/hooks/quotes/useQuoteBuilderState.helpers', () => ({
  loadQuoteSearchProducts: h.search,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    supabaseUrl: 'https://x.invalid',
    supabaseKey: 'anon',
    auth: {
      getSession: () => Promise.resolve({ data: { session: { access_token: 't' } } }),
    },
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const fetchIa = vi.fn();

function abrir(onPick = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QuoteAiSuggestions
        items={[
          {
            product_id: 'ja-tem',
            product_name: 'Caneta',
            quantity: 1,
            unit_price: 1,
            product_category_id: 'cat-1',
          },
        ]}
        clientName="Ana"
        company="ACME"
        onPick={onPick}
      />
    </QueryClientProvider>,
  );
  return onPick;
}

beforeEach(() => {
  h.fetchProducts.mockReset();
  h.search.mockReset();
  fetchIa.mockReset();
  vi.stubGlobal('fetch', fetchIa);
  h.fetchProducts.mockResolvedValue([
    { id: 'ja-tem', name: 'Caneta', sku: 'C1', sale_price: 1 },
    { id: 'p2', name: 'Mochila', sku: 'M2', sale_price: 99, cost_price: 40 },
  ]);
});

describe('QuoteAiSuggestions', () => {
  it('não lê produtos nem chama a IA ao abrir a página', () => {
    abrir();
    expect(h.fetchProducts).not.toHaveBeenCalled();
    expect(fetchIa).not.toHaveBeenCalled();
  });

  it('gera só no botão, sem preço nem custo, e adiciona o produto escolhido', async () => {
    fetchIa.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          recommendations: [{ productId: 'p2', score: 0.9, reason: 'Combina com o cliente' }],
          insights: '',
        }),
    });
    const produto = { id: 'p2', name: 'Mochila', sku: 'M2', price: 99, images: [] };
    h.search.mockResolvedValue([produto]);
    const onPick = abrir();

    await userEvent.click(screen.getByRole('button', { name: 'Sugerir produtos' }));
    const gerar = await screen.findByRole('button', { name: 'Gerar recomendações' });
    expect(fetchIa).not.toHaveBeenCalled();
    await userEvent.click(gerar);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Adicionar ao orçamento Mochila' }),
    );
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(produto));

    const enviado = String(fetchIa.mock.calls[0]?.[1]?.body);
    expect(enviado).not.toContain('ja-tem');
    expect(enviado).not.toMatch(/price|cost/);
  });

  it('limite atingido mostra a mensagem do servidor, sem "Tentar novamente"', async () => {
    fetchIa.mockResolvedValue({
      ok: false,
      status: 429,
      text: () =>
        Promise.resolve(
          JSON.stringify({ code: 'ai_limit', error: 'Cota mensal de IA esgotada (50 de 50).' }),
        ),
    });
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Sugerir produtos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar recomendações' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cota mensal de IA esgotada');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(fetchIa).toHaveBeenCalledTimes(1);
  });

  it('erro e resposta vazia oferecem "Tentar novamente"', async () => {
    fetchIa.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ recommendations: [], insights: 'Serviço indisponível.' }),
    });
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Sugerir produtos' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar recomendações' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(fetchIa).toHaveBeenCalledTimes(2));
  });
});
