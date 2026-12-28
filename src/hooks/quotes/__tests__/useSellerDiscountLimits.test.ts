/**
 * Testes — useSellerDiscountLimits
 *
 * Gerencia limites de desconto por vendedor.
 * Conecta com useDiscountApproval: o limite define quando aprovação é necessária.
 *
 * Invariantes:
 *   - myLimit: null quando user=null (sem DB call)
 *   - myLimit: carregado do DB via maybeSingle() no mount
 *   - setLimit: upsert com user_id, max_discount_percent, set_by, notes
 *   - setLimit: retorna false quando user=null
 *   - setLimit: toast.success quando OK, toast.error quando falha
 *   - deleteLimit: deleta por id, toast.success/error
 *   - fetchAllLimits: carrega lista completa
 *   - estado inicial: limits=[], myLimit=null, isLoading=false
 */
import { createElement, useRef, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useSellerDiscountLimits } from '../useSellerDiscountLimits';

// Wrapper de teste: provê um QueryClient isolado por render tree.
function TestProviders({ children }: { children: ReactNode }) {
  const clientRef = useRef<QueryClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
    });
  }
  return createElement(QueryClientProvider, { client: clientRef.current }, children);
}

const renderHookWithProviders = (hook: () => ReturnType<typeof useSellerDiscountLimits>) =>
  renderHook(hook, { wrapper: TestProviders });

// ── Mocks ─────────────────────────────────────────────────────────────────────
const mockMaybeSingle = vi.fn();
const mockUpsert = vi.fn();
const mockDelete = vi.fn();
const mockOrder = vi.fn();
const mockSelect = vi.fn();
const mockEq = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: mockSelect,
      upsert: mockUpsert,
      delete: mockDelete,
      eq: mockEq,
      order: mockOrder,
      maybeSingle: mockMaybeSingle,
    })),
  },
}));

const mockUser = { id: 'admin-001', email: 'admin@test.com' };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: mockUser })),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Default: fetchMyLimit retorna null (sem limite cadastrado)
  mockSelect.mockReturnValue({
    eq: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: null }) }),
  });
  mockOrder.mockResolvedValue({ data: [], error: null });
  mockUpsert.mockReturnValue({ error: null });
  mockEq.mockReturnValue({ error: null });
  mockDelete.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
});

// ── Estado inicial ────────────────────────────────────────────────────────────
describe('estado inicial', () => {
  it('limits=[], myLimit=null, isLoading=false', () => {
    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    expect(result.current.limits).toEqual([]);
    expect(result.current.myLimit).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('expõe as 5 funções esperadas', () => {
    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    expect(typeof result.current.fetchAllLimits).toBe('function');
    expect(typeof result.current.fetchMyLimit).toBe('function');
    expect(typeof result.current.setLimit).toBe('function');
    expect(typeof result.current.deleteLimit).toBe('function');
  });
});

// ── fetchMyLimit (auto no mount) ──────────────────────────────────────────────
describe('fetchMyLimit', () => {
  it('carrega myLimit do DB no mount', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ data: { max_discount_percent: 15, approval_required_above: null } }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(15));
  });

  // P0 #56: a coluna `approval_required_above` existia no banco mas o hook só lia
  // `max_discount_percent`, então a alçada de bloqueio nunca chegava ao builder.
  it('P0 #56: expõe approval_required_above como myBlockingThreshold', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ data: { max_discount_percent: 10, approval_required_above: 10 } }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(10));
    expect(result.current.myBlockingThreshold).toBe(10);
    expect(result.current.myApprovalThreshold).toBe(10);
  });

  it('P0 #56: myBlockingThreshold fica null quando a coluna não foi preenchida', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ data: { max_discount_percent: 10, approval_required_above: null } }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(10));
    expect(result.current.myBlockingThreshold).toBeNull();
    // Sem alçada de bloqueio, quem manda é o limite de aprovação.
    expect(result.current.myApprovalThreshold).toBe(10);
  });

  it('P0 #56: alçada de bloqueio menor que o limite vira myApprovalThreshold', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi
        .fn()
        .mockResolvedValue({ data: { max_discount_percent: 100, approval_required_above: 10 } }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(100));
    expect(result.current.myBlockingThreshold).toBe(10);
    expect(result.current.myApprovalThreshold).toBe(10);
  });

  it('myLimit = null quando user nao tem limite cadastrado', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(mockSelect).toHaveBeenCalled());
    expect(result.current.myLimit).toBeNull();
  });

  it('nao chama DB quando user = null', async () => {
    const { useAuth } = await import('@/contexts/AuthContext');
    vi.mocked(useAuth).mockReturnValueOnce({ user: null } as never);
    const { supabase } = await import('@/integrations/supabase/client');

    renderHookWithProviders(() => useSellerDiscountLimits());
    await new Promise((r) => {
      setTimeout(r, 50);
    });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  // BUG-LIMIT-SILENT-FAIL regression:
  // Previously { error } was not destructured — a network failure or RLS denial left
  // myLimit=null which callers treated as "no limit configured" → unlimited discounts.
  it('BUG-LIMIT-SILENT-FAIL: sem nenhum valor lido, erro vira teto zero (pede aprovação)', async () => {
    const eqFn = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { message: 'Network error' } }),
    });
    mockSelect.mockReturnValue({ eq: eqFn });

    const { logger } = await import('@/lib/logger');
    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(0));

    expect(result.current.myApprovalThreshold).toBe(0);
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      'Error fetching seller discount limit:',
      expect.anything(),
    );
  });

  it('releitura com erro mantém o último teto lido', async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: { max_discount_percent: 15, approval_required_above: null },
        error: null,
      })
      .mockResolvedValue({ data: null, error: { message: 'Network error' } });
    mockSelect.mockReturnValue({ eq: vi.fn().mockReturnValue({ maybeSingle }) });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await waitFor(() => expect(result.current.myLimit).toBe(15));
    await act(async () => {
      await result.current.fetchMyLimit();
    });

    expect(maybeSingle).toHaveBeenCalledTimes(2);
    expect(result.current.myLimit).toBe(15);
  });
});

// ── setLimit ──────────────────────────────────────────────────────────────────
describe('setLimit', () => {
  it('chama upsert com campos corretos', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    mockUpsert.mockReturnValue({ error: null });

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    await act(async () => {
      await result.current.setLimit('seller-abc', 20, 'aprovado pela diretoria');
    });

    expect(supabase.from).toHaveBeenCalledWith('seller_discount_limits');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'seller-abc',
        max_discount_percent: 20,
        set_by: mockUser.id,
        notes: 'aprovado pela diretoria',
      }),
      expect.objectContaining({ onConflict: 'user_id' }),
    );
  });

  it('retorna true e chama toast.success quando OK', async () => {
    mockUpsert.mockReturnValue({ error: null });
    const { toast } = await import('sonner');

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.setLimit('s1', 15);
    });

    expect(outcome).toBe(true);
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
  });

  it('retorna false e toast.error quando Supabase falha', async () => {
    mockUpsert.mockReturnValue({ error: { message: 'RLS denied' } });
    const { toast } = await import('sonner');

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.setLimit('s1', 99);
    });

    expect(outcome).toBe(false);
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
  });

  it('retorna false quando user = null', async () => {
    const { useAuth } = await import('@/contexts/AuthContext');
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.setLimit('s1', 15);
    });

    expect(outcome).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});

// ── deleteLimit ───────────────────────────────────────────────────────────────
describe('deleteLimit', () => {
  it('retorna true e toast.success quando OK', async () => {
    const mockEqDel = vi.fn().mockResolvedValue({ error: null });
    const { supabase } = await import('@/integrations/supabase/client');
    vi.mocked(supabase.from).mockReturnValue({
      delete: vi.fn().mockReturnValue({ eq: mockEqDel }),
      select: mockSelect,
    } as never);
    const { toast } = await import('sonner');

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.deleteLimit('limit-123');
    });

    expect(outcome).toBe(true);
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
  });

  it('retorna false e toast.error quando Supabase falha', async () => {
    const mockEqDel = vi.fn().mockResolvedValue({ error: { message: 'forbidden' } });
    const { supabase } = await import('@/integrations/supabase/client');
    vi.mocked(supabase.from).mockReturnValue({
      delete: vi.fn().mockReturnValue({ eq: mockEqDel }),
      select: mockSelect,
    } as never);
    const { toast } = await import('sonner');

    const { result } = renderHookWithProviders(() => useSellerDiscountLimits());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.deleteLimit('limit-999');
    });

    expect(outcome).toBe(false);
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
  });
});
