import type { PropsWithChildren } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({ untypedRpc: vi.fn() }));
vi.mock('@/lib/supabase-untyped', () => ({ untypedRpc: h.untypedRpc }));

import { useRespondPublicQuote } from '@/hooks/quotes/usePublicQuoteApproval';

function wrapper({ children }: PropsWithChildren) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Decisão do dono (13/12/2026): resposta por clique no portal não vale (RN-24).
describe('useRespondPublicQuote — aprovação só por e-mail corporativo', () => {
  it.each(['approved', 'rejected'] as const)(
    'recusa %s e não chama submit_quote_response',
    async (response) => {
      const { result } = renderHook(() => useRespondPublicQuote('tok'), { wrapper });
      await expect(result.current.mutateAsync({ response })).rejects.toThrow(
        /Aprovação e pedido ficam no Promo Champions/,
      );
      expect(h.untypedRpc).not.toHaveBeenCalled();
    },
  );
});
