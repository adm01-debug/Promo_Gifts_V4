/**
 * Step "Itens" — bloqueio de quantidade abaixo do minimo de venda (MOQ).
 * Monta o hook real e exercita validateStep('items').
 */
import { describe, it, expect, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as QuotesHooks from '@/hooks/quotes';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/orcamentos/novo', state: null }),
  useParams: () => ({ id: undefined }),
  useSearchParams: () => [new URLSearchParams()],
  useNavigate: () => vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/quotes', async (orig) => {
  const actual = await orig<typeof QuotesHooks>();
  return {
    ...actual,
    useQuotes: () => ({
      createQuote: vi.fn(),
      updateQuote: vi.fn(),
      fetchQuote: vi.fn(),
      isLoading: false,
    }),
    useSellerDiscountLimits: () => ({
      myLimit: 50,
      myApprovalThreshold: 50,
      myBlockingThreshold: null,
    }),
  };
});
vi.mock('@/lib/telemetry/quoteHandoffTelemetry', () => ({ trackQuoteHandoff: vi.fn() }));

import { toast } from 'sonner';
import { useQuoteBuilderState } from '../useQuoteBuilderState';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);
import { mapCartItemsToQuoteItems } from '../useQuoteBuilderState.helpers';

describe('MOQ — step Itens', () => {
  it('bloqueia quando a quantidade esta abaixo do minimo do item', () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });
    act(() => {
      result.current.setItems(
        mapCartItemsToQuoteItems([
          {
            product_id: 'p1',
            product_name: 'Caneca',
            quantity: 5,
            unit_price: 10,
            min_quantity: 50,
          },
        ]),
      );
    });
    let ok = true;
    act(() => {
      ok = result.current.validateStep('items');
    });
    expect(ok).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      'Quantidade abaixo do mínimo de venda',
      expect.objectContaining({ description: expect.stringContaining('Caneca') }),
    );
  });

  it('libera quando a quantidade atinge o minimo ou o item nao tem minimo', () => {
    const { result } = renderHook(() => useQuoteBuilderState(), { wrapper });
    act(() => {
      result.current.setItems(
        mapCartItemsToQuoteItems([
          {
            product_id: 'p1',
            product_name: 'Caneca',
            quantity: 50,
            unit_price: 10,
            min_quantity: 50,
          },
          { product_id: 'p2', product_name: 'Caneta', quantity: 1, unit_price: 2 },
        ]),
      );
    });
    let ok = false;
    act(() => {
      ok = result.current.validateStep('items');
    });
    expect(ok).toBe(true);
  });
});
