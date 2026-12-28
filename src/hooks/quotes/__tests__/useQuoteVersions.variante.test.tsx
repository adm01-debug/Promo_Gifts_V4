/**
 * Nova versão copia variante, tamanho, kit e o local da gravação.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useQuoteVersions } from '../useQuoteVersions';

const h = vi.hoisted(() => ({ fetchQuote: vi.fn(), createQuote: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'update', 'in', 'or']) chain[m] = () => chain;
  chain.single = () => Promise.resolve({ data: null, error: null });
  chain.then = (resolve: (r: unknown) => unknown) =>
    Promise.resolve({ data: [], error: null }).then(resolve);
  return { supabase: { from: () => chain } };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/quotes/useQuotes', () => ({
  useQuotes: () => ({
    fetchQuote: h.fetchQuote,
    createQuote: h.createQuote,
    logQuoteHistory: vi.fn(),
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('createNewVersion', () => {
  it('leva variante, tamanho, kit e local da gravação para a versão nova', async () => {
    h.fetchQuote.mockResolvedValue({
      id: 'q1',
      items: [
        {
          product_id: 'p1',
          product_variant_id: 'v1',
          product_name: 'Camiseta',
          quantity: 10,
          unit_price: 20,
          size_code: 'GG',
          gender: 'unissex',
          kit_group_id: 'k1',
          kit_name: 'Kit boas-vindas',
          personalizations: [
            {
              technique_id: 't1',
              location_code: 'FRENTE',
              location_name: 'Frente',
              personalized_quantity: 10,
            },
          ],
        },
      ],
    });
    h.createQuote.mockResolvedValue(null);
    const { result } = renderHook(() => useQuoteVersions());

    await act(async () => {
      await result.current.createNewVersion('q1');
    });

    expect(h.createQuote).toHaveBeenCalledTimes(1);
    expect(h.createQuote.mock.calls[0]?.[1]?.[0]).toMatchObject({
      product_variant_id: 'v1',
      size_code: 'GG',
      gender: 'unissex',
      kit_group_id: 'k1',
      kit_name: 'Kit boas-vindas',
      personalizations: [
        { location_code: 'FRENTE', location_name: 'Frente', personalized_quantity: 10 },
      ],
    });
  });
});
