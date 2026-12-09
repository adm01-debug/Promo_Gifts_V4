import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { RlsDeniedError } from '@/lib/security/sanitize-error';

const cancelQuote = vi.fn();
const convertQuoteToOrder = vi.fn();
const logHistory = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@/services/quoteLifecycleService', () => ({
  quoteLifecycleService: {
    cancelQuote: (...a: unknown[]) => cancelQuote(...a),
    convertQuoteToOrder: (...a: unknown[]) => convertQuoteToOrder(...a),
    fetchOrderByQuote: vi.fn(),
  },
}));
vi.mock('@/services/quoteService', () => ({
  quoteService: { logHistory: (...a: unknown[]) => logHistory(...a) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
  },
}));

import {
  canCancelQuoteStatus,
  canConvertQuote,
  useCancelQuote,
  useConvertQuoteToOrder,
} from '@/hooks/quotes/useQuoteLifecycle';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => vi.clearAllMocks());

describe('canCancelQuoteStatus', () => {
  it.each(['draft', 'pending', 'sent', 'viewed', 'rejected', 'expired'])(
    '%s pode cancelar',
    (s) => {
      expect(canCancelQuoteStatus(s)).toBe(true);
    },
  );
  it.each(['approved', 'converted', 'cancelled', undefined])('%s não pode', (s) => {
    expect(canCancelQuoteStatus(s)).toBe(false);
  });
});

describe('canConvertQuote', () => {
  const base = {
    status: 'approved',
    hasOrder: false,
    userId: 'u1',
    sellerId: 'u1',
    isCoordOrAbove: false,
  };
  it('vendedor responsável converte orçamento aprovado', () => {
    expect(canConvertQuote(base)).toBe(true);
  });
  it('coordenação converte o de outro vendedor', () => {
    expect(canConvertQuote({ ...base, sellerId: 'u2', isCoordOrAbove: true })).toBe(true);
  });
  it('outro vendedor não converte', () => {
    expect(canConvertQuote({ ...base, sellerId: 'u2' })).toBe(false);
  });
  it('só aprovado, e só sem pedido', () => {
    expect(canConvertQuote({ ...base, status: 'sent' })).toBe(false);
    expect(canConvertQuote({ ...base, hasOrder: true })).toBe(false);
  });
});

describe('useCancelQuote', () => {
  it('cancela, grava histórico e avisa', async () => {
    cancelQuote.mockResolvedValue(undefined);
    const { result } = renderHook(() => useCancelQuote(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('q1');
    });
    expect(cancelQuote).toHaveBeenCalledWith('q1');
    expect(logHistory).toHaveBeenCalledWith('q1', 'u1', 'cancelled', 'Orçamento cancelado', {
      newValue: 'cancelled',
    });
    expect(toastSuccess).toHaveBeenCalledWith('Orçamento cancelado.');
  });

  it('erro: mostra toast com a mensagem e não grava histórico', async () => {
    cancelQuote.mockRejectedValue(new RlsDeniedError('Sem permissão: x'));
    const { result } = renderHook(() => useCancelQuote(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('q1').catch(() => undefined);
    });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastError.mock.calls[0][1]).toEqual({ description: 'Sem permissão: x' });
    expect(logHistory).not.toHaveBeenCalled();
  });
});

describe('useConvertQuoteToOrder', () => {
  it('sucesso: toast com o número do pedido', async () => {
    convertQuoteToOrder.mockResolvedValue({ id: 'o1', order_number: '1001', status: 'confirmed' });
    const { result } = renderHook(() => useConvertQuoteToOrder(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ quoteId: 'q1', sellerId: 's1' });
    });
    expect(toastSuccess).toHaveBeenCalledWith('Pedido 1001 criado.');
  });

  it('erro: toast de falha', async () => {
    convertQuoteToOrder.mockRejectedValue(
      new RlsDeniedError('Este orçamento já foi convertido em pedido.'),
    );
    const { result } = renderHook(() => useConvertQuoteToOrder(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ quoteId: 'q1', sellerId: 's1' }).catch(() => undefined);
    });
    await waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
