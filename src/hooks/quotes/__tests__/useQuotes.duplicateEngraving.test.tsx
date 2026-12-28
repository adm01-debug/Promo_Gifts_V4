import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { useQuotes } from '@/hooks/quotes/useQuotes';

const h = vi.hoisted(() => ({ fetchQuote: vi.fn(), createQuote: vi.fn() }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/services/quoteService', () => ({
  quoteService: {
    fetchQuotes: vi.fn().mockResolvedValue([]),
    fetchQuote: h.fetchQuote,
    createQuote: h.createQuote,
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganization: () => ({ currentOrganization: null, currentOrgId: null }),
}));
vi.mock('@/lib/auth/visibility-scope', () => ({
  useSalesScope: () => ({ scope: 'own', canSeeAll: false }),
}));
// `useQuotes` abre um canal de realtime ao montar; o mock só precisa devolver
// um canal descartável para o efeito de assinatura não explodir.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: () => {
      const canal = {
        on: () => canal,
        subscribe: () => canal,
        unsubscribe: () => Promise.resolve('ok'),
      };
      return canal;
    },
    removeChannel: () => Promise.resolve('ok'),
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('duplicar orçamento com gravação do fornecedor', () => {
  it('leva a origem junto do preço com o acréscimo', async () => {
    h.fetchQuote.mockResolvedValue({
      id: 'q1',
      items: [
        {
          product_id: 'p1',
          product_name: 'Garrafa',
          quantity: 100,
          unit_price: 21.5,
          engraving_source: 'fornecedor',
          engraving_rule_id: 'r1',
          engraving_sale_unit_extra: 1.5,
          personalizations: [{ technique_id: 't1', total_cost: 0, supplier_engraved: true }],
        },
      ],
    });
    h.createQuote.mockResolvedValue({ id: 'q2', quote_number: '2' });
    const { result } = renderHook(() => useQuotes(), { wrapper });

    await act(async () => {
      await result.current.duplicateQuote('q1');
    });

    const [copied] = h.createQuote.mock.calls[0]?.[1] ?? [];
    expect(copied).toMatchObject({
      unit_price: 21.5,
      engraving_source: 'fornecedor',
      personalizations: [expect.objectContaining({ supplier_engraved: true })],
    });
    // Regra e acréscimo quem preenche é o servidor.
    expect(copied).not.toHaveProperty('engraving_rule_id');
    expect(copied).not.toHaveProperty('engraving_sale_unit_extra');
  });
});
