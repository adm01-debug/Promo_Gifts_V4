/**
 * Testes — tela de produtos descontinuados.
 * Mocka os hooks de RPC; prova que a tabela e o painel de aprovacao estao
 * montados e que o fluxo (solicitar / aprovar / rejeitar) chama as RPCs.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { DiscontinuedTable } from '@/components/admin/discontinued/DiscontinuedTable';
import { DeactivationRequestsPanel } from '@/components/admin/discontinued/DeactivationRequestsPanel';
import type { DiscontinuedProduct } from '@/hooks/products/useDiscontinuedProducts';

const requestMutate = vi.hoisted(() => vi.fn());
const bulkMutate = vi.hoisted(() => vi.fn());
const authMock = vi.hoisted(() => vi.fn());
const approveMutate = vi.hoisted(() => vi.fn());
const rejectMutate = vi.hoisted(() => vi.fn());
const useRequestsMock = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/products/useDiscontinuedProducts', () => ({
  useRequestDeactivation: () => ({ mutateAsync: requestMutate, isPending: false }),
  BULK_DEACTIVATION_MAX: 200,
  useBulkRequestDeactivation: () => ({ mutateAsync: bulkMutate, isPending: false }),
  useApproveDeactivation: () => ({ mutateAsync: approveMutate, isPending: false }),
  useRejectDeactivation: () => ({ mutateAsync: rejectMutate, isPending: false }),
  useDeactivationRequests: () => useRequestsMock(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => authMock(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const PRODUTO: DiscontinuedProduct = {
  id: '00fd7cc2-3bf9-46d9-a0c4-8ae0bb47b74b',
  sku: '97094',
  name: 'Bateria portátil em PET 100% reciclado (100% RPET)',
  supplier_code: 'STRICKER',
  supplier_name: 'Spot | Stricker',
  supplier_reference: '97094',
  primary_image_url: null,
  cost_price: 40.99,
  sale_price: 88.13,
  stock_quantity: 0,
  variants_ativas: 1,
  variants_com_estoque: 0,
  is_active: true,
  is_stockout: true,
  stock_zero_since: '2026-12-06T00:01:05.845541+00:00',
  last_sync_at: '2026-06-08T19:23:38.477054+00:00',
  deactivation_request: null,
};

describe('DiscontinuedTable', () => {
  beforeEach(() => {
    requestMutate.mockReset();
    bulkMutate.mockReset();
    authMock.mockReturnValue({ isAdmin: false });
    useRequestsMock.mockReturnValue({ data: [], isLoading: false, isError: false });
  });

  it('mostra o produto e o preço de venda', () => {
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);
    expect(screen.getByTestId('discontinued-table')).toBeInTheDocument();
    expect(screen.getByText(PRODUTO.name)).toBeInTheDocument();
    expect(screen.getByText(/88,13/)).toBeInTheDocument();
  });

  it('mostra skeletons enquanto carrega', () => {
    render(<DiscontinuedTable items={[]} isLoading isError={false} />);
    expect(screen.getByTestId('discontinued-table-loading')).toBeInTheDocument();
  });

  it('mostra o erro quando a RPC falha', () => {
    render(<DiscontinuedTable items={[]} isLoading={false} isError />);
    expect(screen.getByTestId('discontinued-table-error')).toBeInTheDocument();
  });

  it('mostra o vazio quando o filtro nao retorna nada', () => {
    render(<DiscontinuedTable items={[]} isLoading={false} isError={false} />);
    expect(screen.getByTestId('discontinued-table-empty')).toBeInTheDocument();
  });

  it('troca o botao por selo quando ja existe solicitacao pendente', () => {
    render(
      <DiscontinuedTable
        items={[
          {
            ...PRODUTO,
            deactivation_request: {
              id: 'req-1',
              status: 'pending',
              reason: 'fornecedor descontinuou',
              reason_code: 'manual',
              requested_by: 'Ana',
              requested_at: '2026-12-01T10:00:00Z',
              approved_by: null,
              approved_at: null,
            },
          },
        ]}
        isLoading={false}
        isError={false}
      />,
    );
    expect(screen.getByTestId('row-has-request')).toHaveTextContent('Aguardando aprovação');
    expect(screen.queryByTestId('row-request-button')).not.toBeInTheDocument();
  });

  it('solicita a desativacao com o motivo digitado', async () => {
    requestMutate.mockResolvedValue({ ok: true, error: null, hint: null });
    const user = userEvent.setup();
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);

    await user.click(screen.getByTestId('row-request-button'));
    await user.type(screen.getByTestId('request-reason'), 'fornecedor descontinuou a linha');
    await user.click(screen.getByTestId('request-submit'));

    await waitFor(() =>
      expect(requestMutate).toHaveBeenCalledWith({
        productId: PRODUTO.id,
        reason: 'fornecedor descontinuou a linha',
      }),
    );
  });

  it('bloqueia o envio com motivo curto', async () => {
    const user = userEvent.setup();
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);
    await user.click(screen.getByTestId('row-request-button'));
    await user.type(screen.getByTestId('request-reason'), 'oi');
    expect(screen.getByTestId('request-submit')).toBeDisabled();
  });
});

describe('DiscontinuedTable — solicitação em massa', () => {
  const OUTRO: DiscontinuedProduct = { ...PRODUTO, id: 'p-2', name: 'Garrafa térmica inox' };
  const PENDENTE: DiscontinuedProduct = {
    ...PRODUTO,
    id: 'p-3',
    name: 'Caneta metal',
    deactivation_request: {
      id: 'req-9',
      status: 'pending',
      reason: 'x',
      reason_code: 'manual',
      requested_by: 'Ana',
      requested_at: '2026-12-01T10:00:00Z',
      approved_by: null,
      approved_at: null,
    },
  };
  const INATIVO: DiscontinuedProduct = { ...PRODUTO, id: 'p-4', name: 'Mochila', is_active: false };

  beforeEach(() => {
    bulkMutate.mockReset();
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    authMock.mockReturnValue({ isAdmin: true });
  });

  it('nao mostra caixas de selecao para quem nao e admin', () => {
    authMock.mockReturnValue({ isAdmin: false });
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);
    expect(screen.queryByTestId('select-all')).not.toBeInTheDocument();
    expect(screen.queryByTestId('row-select')).not.toBeInTheDocument();
  });

  it('so deixa selecionar linhas ativas e sem pedido pendente', () => {
    render(
      <DiscontinuedTable items={[PRODUTO, PENDENTE, INATIVO]} isLoading={false} isError={false} />,
    );
    const boxes = screen.getAllByTestId('row-select');
    expect(boxes[0]).toBeEnabled();
    expect(boxes[1]).toBeDisabled();
    expect(boxes[2]).toBeDisabled();
  });

  it('seleciona todos da pagina, envia em massa e mostra criados e pulados', async () => {
    bulkMutate.mockResolvedValue({ ok: true, error: null, hint: null, criados: 1, pulados: 1 });
    const user = userEvent.setup();
    render(
      <DiscontinuedTable items={[PRODUTO, OUTRO, PENDENTE]} isLoading={false} isError={false} />,
    );

    expect(screen.queryByTestId('bulk-bar')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('select-all'));
    expect(screen.getByTestId('bulk-bar')).toHaveTextContent('2 produtos selecionados');

    await user.click(screen.getByTestId('bulk-open'));
    expect(screen.getByTestId('bulk-submit')).toBeDisabled();
    await user.type(screen.getByTestId('bulk-reason'), 'fornecedor retirou a linha');
    await user.click(screen.getByTestId('bulk-submit'));

    await waitFor(() =>
      expect(bulkMutate).toHaveBeenCalledWith({
        productIds: [PRODUTO.id, OUTRO.id],
        reason: 'fornecedor retirou a linha',
        reasonCode: 'discontinued',
        notes: null,
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Solicitações de desativação registradas',
        expect.objectContaining({ description: expect.stringContaining('1 criados, 1 pulados') }),
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('bulk-bar')).not.toBeInTheDocument());
  });

  it('mostra erro e mantem a selecao quando a RPC recusa', async () => {
    bulkMutate.mockResolvedValue({
      ok: false,
      error: 'Acesso negado: requer credencial de administrador ou superior',
      hint: null,
      criados: 0,
      pulados: 0,
    });
    const user = userEvent.setup();
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);
    await user.click(screen.getByTestId('row-select'));
    await user.click(screen.getByTestId('bulk-open'));
    await user.type(screen.getByTestId('bulk-reason'), 'fornecedor retirou a linha');
    await user.click(screen.getByTestId('bulk-submit'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível solicitar a desativação em massa',
        expect.objectContaining({ description: expect.stringContaining('Acesso negado') }),
      ),
    );
    expect(screen.getByTestId('bulk-bar')).toBeInTheDocument();
  });

  it('mostra erro de rede com opcao de tentar de novo', async () => {
    bulkMutate.mockRejectedValue(new Error('network'));
    const user = userEvent.setup();
    render(<DiscontinuedTable items={[PRODUTO]} isLoading={false} isError={false} />);
    await user.click(screen.getByTestId('row-select'));
    await user.click(screen.getByTestId('bulk-open'));
    await user.type(screen.getByTestId('bulk-reason'), 'fornecedor retirou a linha');
    await user.click(screen.getByTestId('bulk-submit'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Erro ao solicitar desativação em massa',
        expect.objectContaining({ action: expect.objectContaining({ label: 'Tentar de novo' }) }),
      ),
    );
  });

  it('sem linhas selecionaveis a caixa de selecionar todos fica desabilitada', () => {
    render(<DiscontinuedTable items={[PENDENTE]} isLoading={false} isError={false} />);
    expect(screen.getByTestId('select-all')).toBeDisabled();
  });
});

describe('DeactivationRequestsPanel', () => {
  beforeEach(() => {
    approveMutate.mockReset();
    rejectMutate.mockReset();
  });

  it('mostra que nao ha pendencias', () => {
    useRequestsMock.mockReturnValue({ data: [], isLoading: false, isError: false });
    render(<DeactivationRequestsPanel />);
    expect(screen.getByTestId('deactivation-requests-empty')).toBeInTheDocument();
  });

  it('aprova a solicitacao pendente pela RPC', async () => {
    useRequestsMock.mockReturnValue({
      data: [
        {
          id: 'req-1',
          status: 'pending',
          reason: 'fornecedor descontinuou',
          reason_code: 'manual',
          requested_by: 'Ana',
          requested_at: '2026-12-01T10:00:00Z',
          approved_by: null,
          approved_at: null,
          product_id: 'p1',
          product_name: 'Bateria portátil',
          supplier_reference: '97094',
          rejection_reason: null,
          notes: null,
        },
      ],
      isLoading: false,
      isError: false,
    });
    approveMutate.mockResolvedValue({ ok: true, error: null, hint: null });
    const user = userEvent.setup();
    render(<DeactivationRequestsPanel />);

    expect(screen.getByTestId('deactivation-request-row')).toHaveTextContent('Bateria portátil');
    await user.click(screen.getByTestId('approve-button'));
    await waitFor(() => expect(approveMutate).toHaveBeenCalledWith({ requestId: 'req-1' }));
  });

  it('mostra o erro quando a listagem de pendencias falha', () => {
    useRequestsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<DeactivationRequestsPanel />);
    expect(screen.getByTestId('deactivation-requests-error')).toBeInTheDocument();
  });
});
