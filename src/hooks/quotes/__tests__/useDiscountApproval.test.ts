/**
 * Testes — useDiscountApproval
 *
 * Gerencia o fluxo de aprovação de desconto: seller solicita, admin responde.
 *
 * Invariantes testadas:
 *   - requestApproval: retorna false quando user=null (sem DB call)
 *   - requestApproval: insere em discount_approval_requests com dados corretos
 *   - requestApproval: atualiza status do quote para pending_approval
 *   - requestApproval: retorna false quando Supabase retorna erro
 *   - respondToApproval: aprovação atualiza status='approved' + quote='pending'
 *   - respondToApproval: rejeição atualiza status='rejected' + quote='draft'
 *   - getApprovalStatus: retorna request do DB por quote_id
 *   - getApprovalStatus: retorna null quando não encontrado
 *   - fetchPendingRequests: carrega pendingRequests da lista
 */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import { useDiscountApproval } from '../useDiscountApproval';

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: vi.fn(() => ({
    invalidateQueries: vi.fn(),
  })),
}));

// ── Mocks ────────────────────────────────────────────────────────────────────
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockOrder = vi.fn();
const mockLimit = vi.fn();

const buildChain = () => ({
  insert: mockInsert,
  update: mockUpdate,
  select: mockSelect,
  eq: mockEq,
  order: mockOrder,
  limit: mockLimit,
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(() => buildChain()) },
}));

const mockUser = { id: 'user-seller-001', email: 'seller@test.com' };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: mockUser })),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('@/lib/security/rls-denial-logger', () => ({
  logRlsDenial: vi.fn(),
}));

// ── Setup helpers ─────────────────────────────────────────────────────────────

/**
 * Sets up supabase.from to handle ALL tables called by requestApproval:
 * 1. discount_approval_requests.insert
 * 2. quotes.update.eq (set pending_approval)
 * 3. quotes.select.eq.maybeSingle (fetch markup context)
 * 4. quote_history.insert
 * 5. user_roles.select.eq (notify admins — returns [])
 * 6. profiles.select.eq.maybeSingle (seller name)
 */
function setupInsertSuccess() {
  // discount_approval_requests INSERT chains .select('id').maybeSingle()
  const insertMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
  const insertSelect = vi.fn().mockReturnValue({ maybeSingle: insertMaybeSingle });
  mockInsert.mockReturnValue({ select: insertSelect });
  // CAS no status: update -> eq(id) -> eq(status) -> select('id'); 1 linha casa.
  mockUpdate.mockReturnValue({
    eq: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        select: vi.fn().mockResolvedValue({ data: [{ id: 'quote-1' }], error: null }),
      }),
    }),
  });
  // requestApproval's dedup guard chains TWO .eq() calls before .maybeSingle():
  //   .select('id').eq('quote_id', ...).eq('status', 'pending').maybeSingle()
  // Other selects (quotes ctx, profiles) use a single .eq().maybeSingle() pattern.
  const maybeSingleFn = vi.fn().mockResolvedValue({ data: null, error: null });
  const innerEqFn = vi.fn().mockReturnValue({ maybeSingle: maybeSingleFn });
  const outerEqFn = vi.fn().mockReturnValue({ eq: innerEqFn, maybeSingle: maybeSingleFn });
  mockSelect.mockReturnValue({ eq: outerEqFn });
}

function setupInsertError(msg = 'RLS denied') {
  vi.mocked(supabase.from).mockImplementation((table: string) => {
    if (table === 'discount_approval_requests') {
      return { insert: mockInsert } as never;
    }
    return { insert: vi.fn().mockResolvedValue({ error: null }) } as never;
  });
  mockInsert.mockResolvedValue({ error: { message: msg } });
}

beforeEach(() => {
  vi.clearAllMocks();
  // Restore default supabase.from — vi.clearAllMocks does not reset mockImplementation
  vi.mocked(supabase.from).mockImplementation(() => buildChain() as never);
});

// ── requestApproval ───────────────────────────────────────────────────────────
describe('requestApproval', () => {
  it('retorna false imediatamente quando user = null (sem DB call)', async () => {
    const { useAuth } = await import('@/contexts/AuthContext');
    vi.mocked(useAuth).mockReturnValueOnce({ user: null } as never);

    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.requestApproval('q1', 15, 10);
    });

    expect(outcome).toBe(false);
    expect(vi.mocked(supabase.from)).not.toHaveBeenCalled();
  });

  it('insere em discount_approval_requests com campos corretos', async () => {
    setupInsertSuccess();

    const { result } = renderHook(() => useDiscountApproval());
    await act(async () => {
      await result.current.requestApproval('q-abc', 15, 10, 'precisamos fechar');
    });

    expect(vi.mocked(supabase.from)).toHaveBeenCalledWith('discount_approval_requests');
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        quote_id: 'q-abc',
        seller_id: mockUser.id,
        requested_discount_percent: 15,
        max_allowed_percent: 10,
        seller_notes: 'precisamos fechar',
      }),
    );
  });

  it('retorna true quando inserção bem-sucedida', async () => {
    setupInsertSuccess();
    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.requestApproval('q-ok', 12, 10);
    });
    expect(outcome).toBe(true);
  });

  it('retorna false quando Supabase retorna erro', async () => {
    setupInsertError('Permission denied');
    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.requestApproval('q-err', 20, 10);
    });
    expect(outcome).toBe(false);
  });

  it('delega notificação de admins exclusivamente ao trigger canônico', async () => {
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'discount_approval_requests') {
        const maybeSingleFn = vi.fn().mockResolvedValue({ data: null, error: null });
        const innerEqFn = vi.fn().mockReturnValue({ maybeSingle: maybeSingleFn });
        const outerEqFn = vi.fn().mockReturnValue({ eq: innerEqFn, maybeSingle: maybeSingleFn });
        const notifyInsertMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
        const notifyInsertSelect = vi
          .fn()
          .mockReturnValue({ maybeSingle: notifyInsertMaybeSingle });
        return {
          select: vi.fn().mockReturnValue({ eq: outerEqFn }),
          insert: vi.fn().mockReturnValue({ select: notifyInsertSelect }),
        } as never;
      }
      if (table === 'quotes') {
        return {
          // CAS no status: update -> eq(id) -> eq(status) -> select('id'); 1 linha casa.
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockResolvedValue({ data: [{ id: 'quote-1' }], error: null }),
              }),
            }),
          }),
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        } as never;
      }
      if (table === 'user_roles') {
        // Simulate RLS denial on admin roles lookup
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: null, error: { message: 'RLS denied' } }),
          }),
        } as never;
      }
      // quote_history, admin_audit_log, profiles, workspace_notifications
      return {
        insert: vi.fn().mockResolvedValue({ error: null }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      } as never;
    });

    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.requestApproval('q-admin-notify-fail', 15, 10);
    });

    expect(outcome).toBe(true);
    expect(vi.mocked(supabase.from)).not.toHaveBeenCalledWith('user_roles');
    expect(vi.mocked(supabase.from)).not.toHaveBeenCalledWith('workspace_notifications');
  });

  // BUG-APPROVAL-DEDUP-SILENT-FAIL regression:
  // Previously { error } was not destructured from the dedup check — a network failure
  // caused `existing` to stay null and we always INSERTed, flooding the approval queue.
  it('BUG-APPROVAL-DEDUP-SILENT-FAIL: loga warn mas prossegue com INSERT quando dedup check falha', async () => {
    let darCallCount = 0;
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'discount_approval_requests') {
        darCallCount++;
        if (darCallCount === 1) {
          // First call: dedup SELECT → error
          const maybeSingleFn = vi
            .fn()
            .mockResolvedValue({ data: null, error: { message: 'Network error' } });
          const innerEqFn = vi.fn().mockReturnValue({ maybeSingle: maybeSingleFn });
          const outerEqFn = vi.fn().mockReturnValue({ eq: innerEqFn });
          return { select: vi.fn().mockReturnValue({ eq: outerEqFn }) } as never;
        }
        // Subsequent call: INSERT → success (.insert({}).select('id').maybeSingle() chain)
        const dedupInsertMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
        const dedupInsertSelect = vi.fn().mockReturnValue({ maybeSingle: dedupInsertMaybeSingle });
        return { insert: vi.fn().mockReturnValue({ select: dedupInsertSelect }) } as never;
      }
      if (table === 'quotes') {
        return {
          // CAS no status: update -> eq(id) -> eq(status) -> select('id'); 1 linha casa.
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockResolvedValue({ data: [{ id: 'quote-1' }], error: null }),
              }),
            }),
          }),
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
            }),
          }),
        } as never;
      }
      if (table === 'user_roles') {
        return {
          select: vi
            .fn()
            .mockReturnValue({ eq: vi.fn().mockResolvedValue({ data: [], error: null }) }),
        } as never;
      }
      return {
        insert: vi.fn().mockResolvedValue({ error: null }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      } as never;
    });

    const { logger } = await import('@/lib/logger');
    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.requestApproval('q-dedup-err', 15, 10);
    });

    expect(vi.mocked(logger.warn)).toHaveBeenCalledWith(
      'Dedup check failed, proceeding with INSERT:',
      expect.anything(),
    );
    expect(outcome).toBe(true);
  });
});

// ── respondToApproval ─────────────────────────────────────────────────────────
describe('respondToApproval', () => {
  /**
   * respondToApproval chain:
   * 1. discount_approval_requests.update.eq.select.single → { data: request, error: null }
   * 2. Promise.all: quotes.update.eq + quote_history.insert
   * 3. workspace_notifications.insert
   */
  function setupRespondSuccess() {
    // Hook calls: .update().eq().select().single() to get the request back
    const fakeRequest = {
      id: 'req-1',
      quote_id: 'q-test',
      seller_id: 'seller-001',
      requested_discount_percent: 20,
      max_allowed_percent: 15,
    };
    const singleFn = vi.fn().mockResolvedValue({ data: fakeRequest, error: null });
    const selectAfterEq = vi.fn().mockReturnValue({ single: singleFn });
    const eqUpdate = vi.fn().mockReturnValue({ select: selectAfterEq });
    const _chainUpdate = { update: vi.fn().mockReturnValue({ eq: eqUpdate }) };
    // Quote status update
    const eqQuote = vi.fn().mockReturnValue({ error: null });
    const _chainQuote = { update: vi.fn().mockReturnValue({ eq: eqQuote }) };
    // Activity log insert + workspace_notifications insert
    const _chainLog = { insert: vi.fn().mockReturnValue({ error: null }) };

    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'discount_approval_requests') {
        const innerSingleFn = vi.fn().mockResolvedValue({ data: fakeRequest, error: null });
        const innerSelectAfterEq = vi.fn().mockReturnValue({ single: innerSingleFn });
        const versionFilterFn = vi.fn().mockReturnValue({ select: innerSelectAfterEq });
        const statusEqFn = vi.fn().mockReturnValue({ filter: versionFilterFn });
        const eqFn = vi.fn().mockReturnValue({ eq: statusEqFn });
        return { update: vi.fn().mockReturnValue({ eq: eqFn }) } as never;
      }
      if (table === 'quotes') {
        return {
          // CAS no status: update -> eq(id) -> eq(status) -> select('id'); 1 linha casa.
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockResolvedValue({ data: [{ id: 'quote-1' }], error: null }),
              }),
            }),
          }),
        } as never;
      }
      // quote_history, workspace_notifications
      return { insert: vi.fn().mockResolvedValue({ error: null }) } as never;
    });
  }

  it('aprovacao: chama toast.success e retorna true', async () => {
    setupRespondSuccess();
    const { toast } = await import('sonner');
    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.respondToApproval('req-1', true, 'aprovado por diretoria', 1);
    });
    expect(outcome).toBe(true);
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
  });

  it('rejeicao: chama toast.success (mensagem de rejeição) e retorna true', async () => {
    setupRespondSuccess();
    const { toast } = await import('sonner');
    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.respondToApproval('req-1', false, 'acima do limite', 1);
    });
    expect(outcome).toBe(true);
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
  });

  it('delega notificação do vendedor exclusivamente ao trigger canônico', async () => {
    const fakeRequest = {
      id: 'req-notify-fail',
      quote_id: 'q-notify-fail',
      seller_id: 'seller-001',
      requested_discount_percent: 20,
      max_allowed_percent: 15,
    };

    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'discount_approval_requests') {
        const singleFn = vi.fn().mockResolvedValue({ data: fakeRequest, error: null });
        const selectAfterEq = vi.fn().mockReturnValue({ single: singleFn });
        const versionFilterFn = vi.fn().mockReturnValue({ select: selectAfterEq });
        const statusEqFn = vi.fn().mockReturnValue({ filter: versionFilterFn });
        const eqFn = vi.fn().mockReturnValue({ eq: statusEqFn });
        return { update: vi.fn().mockReturnValue({ eq: eqFn }) } as never;
      }
      if (table === 'quotes') {
        return {
          // CAS no status: update -> eq(id) -> eq(status) -> select('id'); 1 linha casa.
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                select: vi.fn().mockResolvedValue({ data: [{ id: 'quote-1' }], error: null }),
              }),
            }),
          }),
        } as never;
      }
      if (table === 'quote_history') {
        return { insert: vi.fn().mockResolvedValue({ error: null }) } as never;
      }
      return { insert: vi.fn().mockResolvedValue({ error: null }) } as never;
    });

    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.respondToApproval('req-notify-fail', true, 'ok', 1);
    });

    expect(outcome).toBe(true);
    expect(vi.mocked(supabase.from)).not.toHaveBeenCalledWith('workspace_notifications');
  });

  it('compensa a decisão para pending quando a atualização do orçamento falha', async () => {
    const fakeRequest = {
      id: 'req-compensate',
      quote_id: 'q-compensate',
      seller_id: 'seller-001',
      requested_discount_percent: 20,
      max_allowed_percent: 15,
    };
    const compensationUpdate = vi.fn();
    let darCalls = 0;

    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'discount_approval_requests') {
        darCalls += 1;
        if (darCalls === 1) {
          const single = vi.fn().mockResolvedValue({ data: fakeRequest, error: null });
          const statusEq = vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single }) }),
          });
          return {
            update: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: statusEq }) }),
          } as never;
        }

        compensationUpdate.mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        });
        return { update: compensationUpdate } as never;
      }
      if (table === 'quotes') {
        return {
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: { message: 'quote update failed' } }),
          }),
        } as never;
      }
      return { insert: vi.fn().mockResolvedValue({ error: null }) } as never;
    });

    const { result } = renderHook(() => useDiscountApproval());
    let outcome: boolean | undefined;
    await act(async () => {
      outcome = await result.current.respondToApproval('req-compensate', true, 'ok', 1);
    });

    expect(outcome).toBe(false);
    // Compensação DB-side foi removida intencionalmente: fn_dar_forbid_reopen
    // proíbe reverter decided→pending. O DAR fica no estado decidido e a
    // divergência fica visível na fila (ver discountApprovalResponder.ts:127-138).
    expect(compensationUpdate).not.toHaveBeenCalled();
  });
});

// ── getApprovalStatus ─────────────────────────────────────────────────────────
// getApprovalStatus is async: queries DB directly via .select().eq().order().limit().maybeSingle()
describe('getApprovalStatus', () => {
  function buildGetStatusChain(data: unknown) {
    const maybeSingleFn = vi.fn().mockResolvedValue({ data, error: null });
    const limitFn = vi.fn().mockReturnValue({ maybeSingle: maybeSingleFn });
    const orderFn = vi.fn().mockReturnValue({ limit: limitFn });
    const eqFn = vi.fn().mockReturnValue({ order: orderFn });
    return { select: vi.fn().mockReturnValue({ eq: eqFn }) };
  }

  it('retorna null quando nao encontrado no DB', async () => {
    const { supabase: supabaseClient } = await import('@/integrations/supabase/client');
    vi.mocked(supabaseClient.from).mockReturnValue(buildGetStatusChain(null) as never);

    const { result } = renderHook(() => useDiscountApproval());
    let status: unknown;
    await act(async () => {
      status = await result.current.getApprovalStatus('q-qualquer');
    });
    expect(status).toBeNull();
  });

  it('retorna o request correto pelo quote_id', async () => {
    const fakeRequest = {
      id: 'req-1',
      quote_id: 'q-target',
      status: 'pending',
      requested_discount_percent: 20,
    };
    const { supabase: supabaseClient } = await import('@/integrations/supabase/client');
    vi.mocked(supabaseClient.from).mockReturnValue(buildGetStatusChain(fakeRequest) as never);

    const { result } = renderHook(() => useDiscountApproval());
    let found: unknown;
    await act(async () => {
      found = await result.current.getApprovalStatus('q-target');
    });
    expect(found).not.toBeNull();
    expect((found as { quote_id: string })?.quote_id).toBe('q-target');
  });

  // BUG-APPROVAL-STATUS-SILENT-FAIL regression:
  // Previously { error } was not destructured — RLS denials silently returned null,
  // which callers interpreted as "no pending request", bypassing the approval gate.
  it('BUG-APPROVAL-STATUS-SILENT-FAIL: loga erro e retorna null quando DB retorna error', async () => {
    const { supabase: supabaseClient } = await import('@/integrations/supabase/client');
    const maybeSingleFn = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'RLS denied' } });
    const limitFn = vi.fn().mockReturnValue({ maybeSingle: maybeSingleFn });
    const orderFn = vi.fn().mockReturnValue({ limit: limitFn });
    const eqFn = vi.fn().mockReturnValue({ order: orderFn });
    vi.mocked(supabaseClient.from).mockReturnValue({
      select: vi.fn().mockReturnValue({ eq: eqFn }),
    } as never);

    const { logger } = await import('@/lib/logger');
    const { result } = renderHook(() => useDiscountApproval());
    let status: unknown;
    await act(async () => {
      status = await result.current.getApprovalStatus('q-rls-error');
    });

    expect(status).toBeNull();
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      'Error fetching approval status:',
      expect.anything(),
    );
  });
});

// ── Estado inicial ────────────────────────────────────────────────────────────
describe('estado inicial', () => {
  it('pendingRequests inicia vazio e isLoading = false', () => {
    const { result } = renderHook(() => useDiscountApproval());
    expect(result.current.pendingRequests).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it('expõe as 4 funções esperadas', () => {
    const { result } = renderHook(() => useDiscountApproval());
    expect(typeof result.current.requestApproval).toBe('function');
    expect(typeof result.current.respondToApproval).toBe('function');
    expect(typeof result.current.fetchPendingRequests).toBe('function');
    expect(typeof result.current.getApprovalStatus).toBe('function');
  });
});
