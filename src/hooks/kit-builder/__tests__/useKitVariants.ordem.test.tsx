import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useKitVariants } from '../useKitVariants';
import type { KitState } from '@/lib/kit-builder';

const insert = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => {
  const query = {
    select: () => query,
    eq: () => query,
    limit: () => query,
    order: (_column: string, options: { ascending: boolean }) =>
      options.ascending ? Promise.resolve({ data: [], error: null }) : query,
    maybeSingle: () => Promise.resolve({ data: { sort_order: 4 }, error: null }),
    insert: (payload: unknown) => {
      insert(payload);
      return { select: () => ({ single: () => Promise.resolve({ data: {}, error: null }) }) };
    },
  };
  return { supabase: { from: () => query } };
});

describe('useKitVariants.createVariant', () => {
  it('usa a maior posição gravada mais um, não o tamanho da lista', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useKitVariants('kit-1'), { wrapper });
    const kitState: KitState = {
      name: 'Kit',
      kitType: 'montado',
      box: null,
      items: [],
      personalization: { box: { enabled: false }, items: {} },
      totalItemsVolume: 0,
      availableVolume: 0,
      volumeUsagePercent: 0,
      totalWeight: 0,
      boxPrice: 0,
      itemsPrice: 0,
      personalizationPrice: 0,
      totalPrice: 0,
      isValid: false,
      validationErrors: [],
    };

    await act(async () => {
      await result.current.createVariant({ label: 'M', kitState, kitQuantity: 1 });
    });

    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ sort_order: 5 }));
  });
});
