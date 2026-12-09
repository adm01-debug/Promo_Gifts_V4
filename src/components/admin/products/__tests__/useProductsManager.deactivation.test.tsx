/**
 * "Excluir" de Cadastros > Produtos não apaga: cria pedido de desativação pendente
 * (product_deactivation_requests), aprovado por humano em /admin/descontinuados.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  dbInvokeDelete: vi.fn(),
  dbInvokeSingle: vi.fn(),
  logAction: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/hooks/products/useDiscontinuedProducts', () => ({
  useRequestDeactivation: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));
vi.mock('@/lib/db/postgrest', () => ({
  dbInvokeSingle: mocks.dbInvokeSingle,
  dbInvokeDelete: mocks.dbInvokeDelete,
}));
vi.mock('@/hooks/admin', () => ({ useAuditLog: () => ({ logAction: mocks.logAction }) }));
vi.mock('sonner', () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/lib/external-db', () => ({
  fetchPromobrindProducts: vi.fn().mockResolvedValue({ data: [], count: 0 }),
  getProductImageUrl: vi.fn(() => null),
  getProductPrice: vi.fn(() => 0),
  getProductStock: vi.fn(() => 0),
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { type AdminProduct, useProductsManager } from '../useProductsManager';
import {
  DELETE_BUTTON_DEACTIVATION_REASON,
  deactivationRequestErrorMessage,
} from '../useProductDeactivationRequest';

const PRODUCT = { id: 'p-1', sku: '95108', name: 'Caneca Teste', price: 10 } as AdminProduct;

async function openDialogFor(product: AdminProduct) {
  const hook = renderHook(() => useProductsManager());
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  act(() => hook.result.current.openDeleteDialog(product));
  expect(hook.result.current.isDeleteOpen).toBe(true);
  return hook;
}

describe('useProductsManager — Excluir vira pedido de desativação', () => {
  beforeEach(() => vi.clearAllMocks());

  it('cria o pedido pendente pelo fluxo de /admin/descontinuados e nunca faz DELETE', async () => {
    mocks.mutateAsync.mockResolvedValue({ ok: true, error: null, hint: null });
    const { result } = await openDialogFor(PRODUCT);

    await act(() => result.current.handleDelete());

    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      productId: 'p-1',
      reason: DELETE_BUTTON_DEACTIVATION_REASON,
      reasonCode: 'manual',
    });
    expect(mocks.dbInvokeDelete).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Pedido de desativação registrado',
      expect.objectContaining({ description: expect.stringContaining('não foi apagado') }),
    );
    expect(mocks.logAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE', entityType: 'products', entityId: 'p-1' }),
    );
    expect(result.current.isDeleteOpen).toBe(false);
  });

  it('pedido recusado pela RPC: avisa o motivo e não registra auditoria', async () => {
    mocks.mutateAsync.mockResolvedValue({
      ok: false,
      error: 'ja_existe_solicitacao_pendente',
      hint: null,
    });
    const { result } = await openDialogFor(PRODUCT);

    await act(() => result.current.handleDelete());

    expect(mocks.toastError).toHaveBeenCalledWith('Não foi possível pedir a desativação', {
      description: 'Já existe um pedido de desativação pendente para este produto.',
    });
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.logAction).not.toHaveBeenCalled();
    expect(mocks.dbInvokeDelete).not.toHaveBeenCalled();
  });

  it('erro de rede: mostra erro e não apaga nada', async () => {
    mocks.mutateAsync.mockRejectedValue(new Error('falha'));
    const { result } = await openDialogFor(PRODUCT);

    await act(() => result.current.handleDelete());

    expect(mocks.toastError).toHaveBeenCalledWith('Erro ao pedir a desativação do produto');
    expect(mocks.dbInvokeDelete).not.toHaveBeenCalled();
  });

  it('sem produto selecionado não chama a RPC', async () => {
    const hook = renderHook(() => useProductsManager());
    await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
    await act(() => hook.result.current.handleDelete());
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
  });
});

describe('deactivationRequestErrorMessage', () => {
  it('traduz os erros conhecidos da fn_request_product_deactivation', () => {
    expect(
      deactivationRequestErrorMessage({ ok: false, error: 'produto_ja_inativo', hint: null }),
    ).toBe('O produto já está inativo.');
    expect(
      deactivationRequestErrorMessage({ ok: false, error: 'produto_nao_encontrado', hint: null }),
    ).toBe('Produto não encontrado.');
    expect(deactivationRequestErrorMessage({ ok: false, error: 'x', hint: 'dica' })).toBe('dica');
    expect(deactivationRequestErrorMessage({ ok: false, error: null, hint: null })).toBe(
      'Tente novamente.',
    );
  });
});
