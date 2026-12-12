/**
 * Painel de creditos de mockup — contrato de tela.
 *
 * Os hooks de dados sao mockados: o que importa aqui e que o painel (1) mostre
 * os alertas que justificam a migration (conta sem teto, conta no limite do
 * dia, reset atrasado), (2) ofereca o reset manual e (3) recuse o ajuste que
 * deixaria o saldo negativo ANTES de chamar a RPC, que responderia 22023.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { parseMockupCreditoRows } from '@/lib/mockup/creditos';

import { MockupCreditosPanel } from '../MockupCreditosPanel';

const fx = vi.hoisted(() => {
  const CONTA_SEM_TETO = {
    user_id: '22222222-2222-2222-2222-222222222222',
    email: 'semteto@promo.com',
    balance: '10.00',
    daily_limit: null as string | null,
    monthly_limit: null as string | null,
    current_day_spent: '0',
    current_month_spent: '0',
    last_reset_day: null as string | null,
    last_reset_month: null as string | null,
    lifetime_earned: '10.00',
    lifetime_spent: '0',
    jobs_total: '0',
    jobs_custo_estimado: '0',
    ultimo_job: null as string | null,
  };
  const CONTA_NO_LIMITE = {
    ...CONTA_SEM_TETO,
    user_id: '33333333-3333-3333-3333-333333333333',
    email: 'nolimite@promo.com',
    balance: '5.00',
    daily_limit: '25.00',
    monthly_limit: '300.00',
    current_day_spent: '25.00',
    current_month_spent: '120.00',
    last_reset_day: '2020-01-01',
    jobs_total: '4',
    jobs_custo_estimado: '2.40',
    ultimo_job: '2026-12-08T10:00:00Z',
  };
  return {
    CONTA_SEM_TETO,
    CONTA_NO_LIMITE,
    ajustar: vi.fn(),
    limites: vi.fn(),
    resetar: vi.fn(),
    erro: { value: null as unknown },
  };
});

vi.mock('@/hooks/admin/useMockupCreditos', async () => {
  const { parseMockupCreditoRows: parse } = await import('@/lib/mockup/creditos');
  const rows = parse([fx.CONTA_SEM_TETO, fx.CONTA_NO_LIMITE]);
  const vazio = { data: [], isLoading: false, isError: false, error: null };
  return {
    MOCKUP_CREDITOS_QUERY_KEY: ['admin-mockup-creditos'],
    MOCKUP_JOBS_QUERY_KEY: ['admin-mockup-jobs'],
    MOCKUP_EXTRATO_QUERY_KEY: ['admin-mockup-extrato'],
    MOCKUP_TEMPLATES_QUERY_KEY: ['admin-mockup-templates'],
    MOCKUP_LINKS_QUERY_KEY: ['admin-mockup-links-aprovacao'],
    MOCKUP_CREDITOS_LIMIT: 100,
    MOCKUP_LISTA_LIMIT: 25,
    useMockupCreditosPainel: () => ({
      data: fx.erro.value ? undefined : rows,
      isLoading: false,
      isError: fx.erro.value !== null,
      error: fx.erro.value,
    }),
    useMockupJobsRecentes: () => vazio,
    useMockupExtrato: () => vazio,
    useMockupTemplates: () => vazio,
    useMockupLinksAprovacao: () => vazio,
    useAjustarCreditoMockup: () => ({ mutate: fx.ajustar, isPending: false }),
    useDefinirLimitesMockup: () => ({ mutate: fx.limites, isPending: false }),
    useResetarLimitesMockup: () => ({ mutate: fx.resetar, isPending: false }),
  };
});

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MockupCreditosPanel />
    </QueryClientProvider>,
  );
}

describe('MockupCreditosPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fx.erro.value = null;
  });

  it('lista as contas e marca sem teto, limite do dia e reset atrasado', () => {
    renderPanel();
    expect(screen.getAllByTestId('linha-credito-mockup')).toHaveLength(2);
    expect(screen.getByText('semteto@promo.com')).toBeInTheDocument();
    expect(screen.getByText('nolimite@promo.com')).toBeInTheDocument();
    expect(screen.getByText('sem teto')).toBeInTheDocument();
    expect(screen.getByText('reset atrasado')).toBeInTheDocument();
    // KPI "No limite do dia" = 1 (a conta com daily_limit 25 e gasto 25)
    expect(screen.getByText('No limite do dia')).toBeInTheDocument();
  });

  it('o botao de reset chama a RPC de reset', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByTestId('resetar-limites-mockup'));
    expect(fx.resetar).toHaveBeenCalledTimes(1);
  });

  it('recusa o ajuste que deixaria o saldo negativo, sem chamar a RPC', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getAllByTestId('abrir-ajuste-credito')[0]);
    const valor = screen.getByLabelText(/Valor/);
    await user.type(valor, '-999');
    expect(screen.getByTestId('erro-ajuste-credito')).toBeInTheDocument();
    expect(screen.getByTestId('confirmar-ajuste-credito')).toBeDisabled();
    expect(fx.ajustar).not.toHaveBeenCalled();
  });

  it('aceita o ajuste valido e manda user_id, delta e motivo', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getAllByTestId('abrir-ajuste-credito')[0]);
    await user.type(screen.getByLabelText(/Valor/), '25');
    await user.type(screen.getByLabelText(/Motivo/), 'credito de teste');
    await user.click(screen.getByTestId('confirmar-ajuste-credito'));
    expect(fx.ajustar).toHaveBeenCalledTimes(1);
    expect(fx.ajustar.mock.calls[0][0]).toEqual({
      userId: fx.CONTA_SEM_TETO.user_id,
      delta: 25,
      motivo: 'credito de teste',
    });
  });

  it('recusa limite diario acima do mensal', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getAllByTestId('abrir-limites-credito')[1]);
    const diario = screen.getByLabelText(/Limite diario/);
    await user.clear(diario);
    await user.type(diario, '400');
    expect(screen.getByTestId('erro-limites-credito')).toBeInTheDocument();
    expect(screen.getByTestId('confirmar-limites-credito')).toBeDisabled();
    expect(fx.limites).not.toHaveBeenCalled();
  });

  it('erro PGRST202 aponta a migration que falta', () => {
    fx.erro.value = { code: 'PGRST202' };
    renderPanel();
    expect(screen.getByTestId('erro-painel-creditos-mockup').textContent).toContain(
      '20261209171000_mockup_job_e_credito_porta_de_entrada',
    );
  });

  it('o parse usado no mock preserva limite nulo', () => {
    const [r] = parseMockupCreditoRows([fx.CONTA_SEM_TETO]);
    expect(r.dailyLimit).toBeNull();
  });
});
