/**
 * Handoff da PDP: o FAB navega para `/orcamentos/novo?productId=<id>` e o hook
 * precisa (a) criar o item e (b) NÃO apagar o `productId` da URL — antes a
 * limpeza usava `location.pathname` puro e o F5 perdia o produto.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as QuotesHooks from '@/hooks/quotes';

const replaceState = vi.fn();

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/orcamentos/novo', state: null }),
  useParams: () => ({ id: undefined }),
  useSearchParams: () => [new URLSearchParams('productId=abc-123')],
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

import { useQuoteBuilderState } from '../useQuoteBuilderState';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('useQuoteBuilderState — prefill vindo da PDP', () => {
  beforeEach(() => {
    replaceState.mockReset();
    window.history.replaceState = replaceState as unknown as typeof window.history.replaceState;
  });

  it('mantém ?productId= na URL ao invés de limpar a query', async () => {
    renderHook(() => useQuoteBuilderState(), { wrapper });

    await waitFor(() => expect(replaceState).toHaveBeenCalled());

    const url = String(replaceState.mock.calls.at(-1)?.[2] ?? '');
    expect(url).toBe('/orcamentos/novo?productId=abc-123');
  });
});