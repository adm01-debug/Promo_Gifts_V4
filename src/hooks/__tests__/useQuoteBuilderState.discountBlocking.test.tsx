/**
 * P0 #56 — alçada máxima de desconto (isDiscountBeyondApproval)
 *
 * `seller_discount_limits` tem DUAS colunas e em produção
 * `approval_required_above` nunca é maior que `max_discount_percent`
 * (10 vendedores iguais, 76 com a alçada de bloqueio abaixo do limite).
 * Antes desta correção o hook lia só `max_discount_percent`, então o vendedor
 * conseguia enviar um orçamento com desconto acima da alçada máxima — pedido que
 * o gestor não tem poder de aprovar.
 *
 * Cobre:
 *   - desconto acima da alçada máxima → bloqueio + flag para a UI;
 *   - desconto entre a alçada de aprovação e a máxima → apenas aprovação;
 *   - sem coluna preenchida → comportamento anterior preservado.
 */
import { renderHook, act } from '@testing-library/react';
import { useQuoteBuilderState } from '@/hooks/quotes/useQuoteBuilderState';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock('sonner', () => ({
  toast: { error: toastError, success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ state: null, pathname: '/orcamentos/novo' }),
  useParams: () => ({ id: undefined }),
  useSearchParams: () => [new URLSearchParams()],
}));

// Subtotal real fixo: qty 10 × R$100 = R$1000.
const { FIXED_ITEMS, LIMITS } = vi.hoisted(() => ({
  FIXED_ITEMS: [
    {
      product_id: 'p-1',
      product_name: 'Produto Teste',
      product_sku: 'SKU-1',
      quantity: 10,
      unit_price: 100,
      personalizations: [],
    },
  ],
  LIMITS: { myApprovalThreshold: 5 as number | null, myBlockingThreshold: 10 as number | null },
}));

vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => ({
    createQuote: vi.fn(),
    updateQuote: vi.fn(),
    fetchQuote: vi.fn(),
    isLoading: false,
  }),
  useSellerDiscountLimits: () => ({
    myLimit: LIMITS.myApprovalThreshold,
    myApprovalThreshold: LIMITS.myApprovalThreshold,
    myBlockingThreshold: LIMITS.myBlockingThreshold,
  }),
  useDiscountApproval: () => ({ requestApproval: vi.fn() }),
  useQuoteItems: () => ({
    items: FIXED_ITEMS,
    setItems: vi.fn(),
    activeItemIndex: 0,
    setActiveItemIndex: vi.fn(),
    expandedItems: new Set(),
    setExpandedItems: vi.fn(),
    toggleExpanded: vi.fn(),
    addProductWithColor: vi.fn(),
    updateItemQuantity: vi.fn(),
    updateItemPrice: vi.fn(),
    removeItem: vi.fn(),
    handlePersonalizationsChange: vi.fn(),
    confirmItemPrice: vi.fn(),
  }),
  useAutoSaveQuote: () => ({ clearAutoSave: vi.fn() }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-123' } }),
}));

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('useQuoteBuilderState — alçada máxima (P0 #56)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    LIMITS.myApprovalThreshold = 5;
    LIMITS.myBlockingThreshold = 10;
  });

  it('desconto acima da alçada máxima marca isDiscountBeyondApproval', () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(12);
    });

    expect(result.current.realDiscountPercent).toBe(12);
    expect(result.current.isDiscountExceeded).toBe(true);
    expect(result.current.isDiscountBeyondApproval).toBe(true);
    expect(result.current.maxApprovalPercent).toBe(10);
  });

  it('desconto entre a alçada de aprovação e a máxima NÃO fica bloqueado', () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(8);
    });

    expect(result.current.realDiscountPercent).toBe(8);
    expect(result.current.isDiscountExceeded).toBe(true);
    expect(result.current.isDiscountBeyondApproval).toBe(false);
  });

  it('desconto exatamente na alçada máxima não é bloqueado (boundary inclusiva)', () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(10);
    });

    expect(result.current.isDiscountBeyondApproval).toBe(false);
  });

  it('sem alçada máxima cadastrada, nada é bloqueado', () => {
    LIMITS.myBlockingThreshold = null;
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(90);
    });

    expect(result.current.isDiscountBeyondApproval).toBe(false);
  });

  it('handleSaveQuote recusa fechar o orçamento acima da alçada máxima', async () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(12);
    });

    await act(async () => {
      await result.current.handleSaveQuote('pending');
    });

    expect(toastError).toHaveBeenCalledWith(
      'Desconto acima da alçada máxima',
      expect.objectContaining({ description: expect.stringContaining('12.00%') }),
    );
  });

  it('handleSaveQuote não bloqueia por alçada quando o desconto está dentro dela', async () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });

    act(() => {
      result.current.setDiscountType('percent');
      result.current.setDiscountValue(8);
    });

    await act(async () => {
      await result.current.handleSaveQuote('pending');
    });

    expect(toastError).not.toHaveBeenCalledWith(
      'Desconto acima da alçada máxima',
      expect.anything(),
    );
  });
});
