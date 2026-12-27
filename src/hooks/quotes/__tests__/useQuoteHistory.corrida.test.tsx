import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useQuoteHistory } from '../useQuoteHistory';

type Resposta = { data: { id: string }[]; error: null };
const pendentes = vi.hoisted(() => new Map<string, (value: Resposta) => void>());

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_column: string, quoteId: string) => ({
          order: () => ({
            limit: () =>
              new Promise<Resposta>((resolve) => {
                pendentes.set(quoteId, resolve);
              }),
          }),
        }),
      }),
    }),
  },
}));

describe('histórico do orçamento: resposta atrasada', () => {
  it('não sobrescreve o do orçamento aberto depois', async () => {
    const { result } = renderHook(() => useQuoteHistory());
    let primeira: Promise<unknown> = Promise.resolve();
    let segunda: Promise<unknown> = Promise.resolve();
    act(() => {
      primeira = result.current.fetchHistory('antigo');
      segunda = result.current.fetchHistory('atual');
    });

    await act(async () => {
      pendentes.get('atual')?.({ data: [{ id: 'h-atual' }], error: null });
      await segunda;
    });
    await act(async () => {
      pendentes.get('antigo')?.({ data: [{ id: 'h-antigo' }], error: null });
      await primeira;
    });

    expect(result.current.history.map((entry) => entry.id)).toEqual(['h-atual']);
    expect(result.current.isLoading).toBe(false);
  });
});
