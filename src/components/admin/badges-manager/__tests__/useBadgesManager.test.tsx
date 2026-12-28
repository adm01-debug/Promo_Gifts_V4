import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useBadgesManager } from '../useBadgesManager';
import type { BadgeDefinitionInsert } from '../types';

const { insert, eq, toast } = vi.hoisted(() => ({
  insert: vi.fn(),
  eq: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/supabase-untyped', () => ({
  untypedFrom: () => ({
    select: () => ({ order: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }),
    insert,
    update: () => ({ eq }),
  }),
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

describe('useBadgesManager', () => {
  beforeEach(() => vi.clearAllMocks());

  it('badge criada pela tela nunca é de sistema', async () => {
    insert.mockResolvedValue({ error: null });
    const { result } = renderHook(() => useBadgesManager(), { wrapper });

    await act(() =>
      result.current.createBadge.mutateAsync({ is_system: true } as BadgeDefinitionInsert),
    );

    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ is_system: false }));
  });

  it('falha ao alternar avisa o admin', async () => {
    eq.mockResolvedValue({ error: new Error('negado') });
    const { result } = renderHook(() => useBadgesManager(), { wrapper });

    act(() => result.current.toggleBadge.mutate({ id: 'b1', enabled: false }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0]?.[0]).toBe('Falha ao alternar status');
  });
});
