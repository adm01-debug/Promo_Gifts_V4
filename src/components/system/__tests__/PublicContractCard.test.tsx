/**
 * PublicContractCard (/admin/status): PASS/WARN/FAIL, destaque de custo exposto (P0), erro 42501,
 * vazio e validação da forma do RPC fn_dev_public_contract.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicContractCard } from '../PublicContractCard';
import { costLeakFailures, parsePublicContract } from '@/hooks/admin/usePublicContract';

const untypedRpc = vi.fn();
vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: (...args: unknown[]) => untypedRpc(...args),
}));

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PublicContractCard />
    </QueryClientProvider>,
  );
}

const PASS_ROW = { check_name: 'zero_variantes_orfas', status: 'PASS', detail: 'orfas=0' };
const WARN_ROW = { check_name: 'todo_visivel_tem_preco', status: 'WARN', detail: 'sem_preco=907' };

describe('PublicContractCard', () => {
  beforeEach(() => {
    untypedRpc.mockReset();
  });

  it('mostra PASS e WARN sem o alerta de custo', async () => {
    untypedRpc.mockResolvedValue({ data: [PASS_ROW, WARN_ROW], error: null });
    renderCard();

    expect(await screen.findByText('zero_variantes_orfas')).toBeInTheDocument();
    expect(screen.getByText('PASS')).toBeInTheDocument();
    expect(screen.getByText('WARN')).toBeInTheDocument();
    expect(screen.getByText('sem_preco=907')).toBeInTheDocument();
    expect(screen.queryByTestId('public-contract-cost-alert')).not.toBeInTheDocument();
    expect(untypedRpc).toHaveBeenCalledWith('fn_dev_public_contract');
  });

  it('destaca custo exposto quando um check P0 de custo está em FAIL', async () => {
    untypedRpc.mockResolvedValue({
      data: [
        { check_name: 'P0_cost_price_nao_vaza', status: 'FAIL', detail: 'linhas_com_custo=3' },
        PASS_ROW,
      ],
      error: null,
    });
    renderCard();

    const alert = await screen.findByTestId('public-contract-cost-alert');
    expect(alert).toHaveTextContent('Custo de produto exposto ao público');
    expect(alert).toHaveTextContent('P0_cost_price_nao_vaza');
    expect(screen.getByText('FAIL')).toBeInTheDocument();
  });

  it('FAIL que não é de custo não dispara o destaque de custo', async () => {
    untypedRpc.mockResolvedValue({
      data: [{ check_name: 'zero_imagens_orfas', status: 'FAIL', detail: 'orfas=2' }],
      error: null,
    });
    renderCard();

    expect(await screen.findByText('zero_imagens_orfas')).toBeInTheDocument();
    expect(screen.queryByTestId('public-contract-cost-alert')).not.toBeInTheDocument();
  });

  it('mostra o erro 42501 com botão para tentar de novo e refaz a chamada', async () => {
    // O hook tenta 2x (retry: 1) antes de mostrar o erro.
    untypedRpc.mockResolvedValue({
      data: null,
      error: { message: 'forbidden: requer papel dev', code: '42501' },
    });
    renderCard();

    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      'forbidden: requer papel dev',
    );

    untypedRpc.mockResolvedValue({ data: [PASS_ROW], error: null });
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('zero_variantes_orfas')).toBeInTheDocument();
  });

  it('mostra o estado vazio quando nenhum check volta', async () => {
    untypedRpc.mockResolvedValue({ data: [], error: null });
    renderCard();

    expect(await screen.findByText('Nenhum check retornado.')).toBeInTheDocument();
  });

  it('mostra o skeleton enquanto carrega e Reverificar chama o RPC de novo', async () => {
    untypedRpc.mockResolvedValue({ data: [PASS_ROW], error: null });
    renderCard();

    expect(screen.getByTestId('public-contract-loading')).toBeInTheDocument();
    await screen.findByText('zero_variantes_orfas');

    await userEvent.click(screen.getByRole('button', { name: /Reverificar/ }));
    await waitFor(() => expect(untypedRpc).toHaveBeenCalledTimes(2));
  });
});

describe('parsePublicContract / costLeakFailures', () => {
  it('rejeita payload fora do contrato', () => {
    expect(() => parsePublicContract({ foo: 1 })).toThrow('Resposta inesperada');
    expect(() => parsePublicContract([{ check_name: 'x', status: 'OK', detail: '' }])).toThrow(
      'Resposta inesperada',
    );
  });

  it('null vira lista vazia e só FAIL de check de custo entra em costLeakFailures', () => {
    expect(parsePublicContract(null)).toEqual([]);
    const checks = parsePublicContract([
      { check_name: 'anon_SEM_grant_custo', status: 'FAIL', detail: 'anon_grant_cost=true' },
      { check_name: 'P0_suggested_nao_vaza', status: 'PASS', detail: 'linhas=0' },
      { check_name: 'matviews_populadas', status: 'FAIL', detail: 'nao_populadas=1' },
    ]);
    expect(costLeakFailures(checks).map((c) => c.check_name)).toEqual(['anon_SEM_grant_custo']);
  });
});
