/**
 * useQuotesListPage — cancelamento individual: o registro fica, só o status muda.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

const mockCancelQuote = vi.fn<(id: string) => Promise<boolean>>();
const mockCreateQuote = vi.fn();

vi.mock('@/hooks/quotes', async () => {
  const actual = await vi.importActual('@/hooks/quotes');
  return {
    ...actual,
    useQuotes: () => ({
      quotes: [
        { id: 'q1', quote_number: 'ORC-1', status: 'pending', total: 10, created_at: '2026-01-01' },
        { id: 'q2', quote_number: 'ORC-2', status: 'pending', total: 20, created_at: '2026-01-02' },
      ],
      isLoading: false,
      error: null,
      cancelQuote: mockCancelQuote,
      fetchQuote: vi.fn(),
      createQuote: mockCreateQuote,
      duplicateQuote: vi.fn(),
      updateQuoteStatus: vi.fn(),
    }),
  };
});

const toastSuccess = vi.fn();
const toastError = vi.fn();
const toastWarning = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
    warning: (...a: unknown[]) => toastWarning(...a),
  },
}));

const showUndoToast = vi.fn();
vi.mock('@/utils/undoToast', () => ({
  showUndoToast: (...a: unknown[]) => showUndoToast(...a),
}));

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

import { useQuotesListPage } from '@/pages/quotes/useQuotesListPage';

function wrapper({ children }: { children: ReactNode }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

describe('useQuotesListPage — cancelar um orçamento (handleDelete)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCancelQuote.mockResolvedValue(true);
  });

  async function cancel(id: string | null) {
    const { result } = renderHook(() => useQuotesListPage(), { wrapper });
    act(() => result.current.setDeleteConfirmId(id));
    await act(async () => {
      await result.current.handleDelete();
    });
    return result;
  }

  it('sucesso: cancela, avisa e não oferece desfazer nem recria o orçamento', async () => {
    const result = await cancel('q1');
    expect(mockCancelQuote).toHaveBeenCalledExactlyOnceWith('q1');
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith('Orçamento cancelado.');
    expect(result.current.deleteConfirmId).toBeNull();
    expect(showUndoToast).not.toHaveBeenCalled();
    expect(mockCreateQuote).not.toHaveBeenCalled();
  });

  it('recusa do banco: nenhum aviso de sucesso', async () => {
    mockCancelQuote.mockResolvedValue(false);
    const result = await cancel('q1');
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(result.current.isDeleting).toBe(false);
  });

  it('sem id: não chama o banco', async () => {
    await cancel(null);
    expect(mockCancelQuote).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('reentrada: 2 confirmações simultâneas cancelam uma vez só', async () => {
    let resolve!: (v: boolean) => void;
    mockCancelQuote.mockImplementation(
      () =>
        new Promise<boolean>((res) => {
          resolve = res;
        }),
    );
    const { result } = renderHook(() => useQuotesListPage(), { wrapper });
    act(() => result.current.setDeleteConfirmId('q1'));
    await act(async () => {
      const first = result.current.handleDelete();
      const second = result.current.handleDelete();
      resolve(true);
      await Promise.all([first, second]);
    });
    expect(mockCancelQuote).toHaveBeenCalledTimes(1);
  });
});
