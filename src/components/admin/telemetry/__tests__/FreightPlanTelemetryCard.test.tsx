import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FreightPlanTelemetryCard } from '../FreightPlanTelemetryCard';

const h = vi.hoisted(() => ({
  result: { data: [] as unknown[], error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const proxy: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'gte', 'order']) proxy[m] = () => proxy;
      proxy.limit = () => Promise.resolve(h.result);
      return proxy;
    },
  },
}));

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FreightPlanTelemetryCard />
    </QueryClientProvider>,
  );
}

const evento = (origin: string, status: string) => ({ metadata: { origin, status } });

beforeEach(() => {
  h.result = { data: [], error: null };
});

describe('FreightPlanTelemetryCard', () => {
  it('conta por origem e resultado e alerta quando faltam muitos dados', async () => {
    h.result.data = [
      evento('quote', 'ok'),
      evento('quote', 'dados_insuficientes'),
      evento('kit', 'nao_cabe'),
    ];
    abrir();

    expect(await screen.findByTestId('freight-quote-ok')).toHaveTextContent('1');
    expect(screen.getByTestId('freight-kit-nao_cabe')).toHaveTextContent('1');
    expect(screen.getByTestId('freight-simulator-ok')).toHaveTextContent('0');
    expect(screen.getByRole('alert')).toHaveTextContent('33% dos cálculos');
  });

  it('sem eventos diz que não houve cálculo', async () => {
    abrir();
    expect(await screen.findByText('Nenhum plano calculado no período.')).toBeInTheDocument();
  });

  it('erro de leitura aparece com nova tentativa', async () => {
    h.result = { data: [], error: { message: 'sem permissão' } };
    abrir();
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});
