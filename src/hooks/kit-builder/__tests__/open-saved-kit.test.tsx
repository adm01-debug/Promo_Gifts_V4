import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => from(...(args as [])),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => {},
  },
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));
vi.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams('kit=k-outro'), () => {}],
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@/hooks/kit-builder/useCustomKitPersistence', () => ({
  useCustomKitPersistence: () => ({
    isSaving: false,
    saveKit: vi.fn(),
    savedKits: [],
    isLoadingKits: false,
  }),
}));
vi.mock('@/pages/kit-builder/useKitBuilderQuote', () => ({
  useKitBuilderQuote: () => ({ client: null, setClient: vi.fn() }),
}));
vi.mock('@/hooks/kit-builder/useKitCatalogPriceRefresh', () => ({
  useKitCatalogPriceRefresh: () => ({ refresh: vi.fn(), isRefreshing: false }),
}));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: vi.fn() }));

const { useKitBuilderPageState } = await import('../useKitBuilderPageState');

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('abrir kit salvo fora da lista', () => {
  beforeEach(() => {
    from.mockClear();
    select.mockClear();
    eq.mockClear();
    maybeSingle.mockReset();
  });

  it('busca no banco quando o kit não está na lista do usuário', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    renderHook(() => useKitBuilderPageState(), { wrapper });
    await waitFor(() => expect(maybeSingle).toHaveBeenCalled());
    expect(from).toHaveBeenCalledWith('custom_kits');
    expect(eq).toHaveBeenCalledWith('id', 'k-outro');
  });

  it('informa que o link pode ser de outra pessoa quando não encontra', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useKitBuilderPageState(), { wrapper });
    await waitFor(() => expect(result.current.state.hydrationError).toContain('sem permissão'));
    expect(result.current.state.isHydrating).toBe(false);
  });

  it('distingue falha de consulta de kit inexistente', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'network down' } });
    const { result } = renderHook(() => useKitBuilderPageState(), { wrapper });
    await waitFor(() => expect(result.current.state.hydrationError).toContain('Não foi possível carregar'));
    expect(result.current.state.hydrationError).not.toContain('sem permissão');
    expect(result.current.state.isHydrating).toBe(false);
  });
});
