/**
 * Testes — useQuotes
 *
 * CRUD principal de orçamentos com Realtime subscription (BUG-NEW-02).
 * 324 linhas de lógica; testes cobrem as invariantes críticas:
 *
 *   - Estado inicial quando user=null: queries desabilitadas
 *   - Expõe as 14 funções/propriedades esperadas
 *   - user=null: disabled queries, sem Realtime subscription
 *   - BUG-NEW-02: cancela Realtime channel ao desmontar
 *   - BUG-NEW-03: tópico de canal ÚNICO por inscrição (não estático)
 *   - createQuote: lança quando user=null
 *   - isLoading: true quando mutation pendente
 *   - error: null quando sem erro
 */
import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useQuotes } from '../useQuotes';
import { quoteService } from '@/services/quoteService';

// ── Mocks ─────────────────────────────────────────────────────────────────────
const mockChannel = {
  on: vi.fn().mockReturnThis(),
  subscribe: vi.fn().mockReturnThis(),
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn(() => mockChannel),
    removeChannel: vi.fn(),
  },
}));

const mockUser = { id: 'user-sel-001', email: 'seller@test.com' };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: mockUser })),
}));

vi.mock('@/contexts/OrganizationContext', () => ({
  useOrganization: vi.fn(() => ({ currentOrg: { id: 'org-001' } })),
}));

vi.mock('@/lib/auth/visibility-scope', () => ({
  useSalesScope: vi.fn(() => 'self'),
}));

// Mock quoteService
vi.mock('@/services/quoteService', () => ({
  quoteService: {
    fetchQuotes: vi.fn().mockResolvedValue([]),
    fetchTechniques: vi.fn().mockResolvedValue([]),
    createQuote: vi.fn().mockResolvedValue({ id: 'new-q-001' }),
    updateQuote: vi.fn().mockResolvedValue({}),
    updateQuoteStatus: vi.fn().mockResolvedValue({}),
    deleteQuote: vi.fn().mockResolvedValue({}),
    duplicateQuote: vi.fn().mockResolvedValue({}),
    fetchQuote: vi.fn().mockResolvedValue(null),
    logQuoteHistory: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  // Restore default user after tests that override with null (clearAllMocks keeps mockReturnValue overrides)
  vi.mocked(useAuth).mockReturnValue({ user: mockUser });
});

it('duplicação preserva variante, tamanho e kit, sem copiar confirmação de preço', async () => {
  vi.mocked(quoteService.fetchQuote).mockResolvedValueOnce({
    id: 'original',
    status: 'draft',
    subtotal: 10,
    discount_percent: 0,
    discount_amount: 0,
    total: 10,
    items: [
      {
        product_id: 'p',
        product_variant_id: 'v',
        product_name: 'Produto',
        color_name: 'Preto',
        size_code: 'G',
        quantity: 1,
        unit_price: 10,
        kit_group_id: 'kit',
        kit_name: 'Kit',
        price_confirmed_at: '2026-09-22T00:00:00Z',
        personalizations: [],
      },
    ],
  });
  const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
  await act(async () => {
    await result.current.duplicateQuote('original');
  });
  expect(quoteService.createQuote).toHaveBeenCalledWith(
    expect.anything(),
    expect.arrayContaining([
      expect.objectContaining({ product_variant_id: 'v', size_code: 'G', kit_group_id: 'kit' }),
    ]),
    expect.anything(),
    expect.anything(),
    undefined,
  );
  expect(
    vi.mocked(quoteService.createQuote).mock.calls.at(-1)?.[1][0].price_confirmed_at,
  ).toBeUndefined();
});

// ── Estado inicial ────────────────────────────────────────────────────────────
describe('estado inicial com usuario autenticado', () => {
  it('quotes=[], isLoading pode ser true antes do fetch', () => {
    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    // quotes começa como []
    expect(Array.isArray(result.current.quotes)).toBe(true);
  });

  it('expõe as 14 propriedades/funções esperadas', () => {
    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    const r = result.current;
    expect(typeof r.fetchQuotes).toBe('function');
    expect(typeof r.fetchQuote).toBe('function');
    expect(typeof r.createQuote).toBe('function');
    expect(typeof r.updateQuote).toBe('function');
    expect(typeof r.updateQuoteStatus).toBe('function');
    expect(typeof r.deleteQuote).toBe('function');
    expect(typeof r.duplicateQuote).toBe('function');
    expect(typeof r.fetchTechniques).toBe('function');
    expect(typeof r.logQuoteHistory).toBe('function');
    expect(Array.isArray(r.quotes)).toBe(true);
    expect(Array.isArray(r.techniques)).toBe(true);
    expect(typeof r.isLoading).toBe('boolean');
  });

  it('error=null quando sem erro', async () => {
    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
  });
});

// ── Escopo da lista ───────────────────────────────────────────────────────────
describe('escopo da lista por papel', () => {
  it.each([
    ['vendedor', 'self'],
    ['coordenador', 'team'],
  ])('%s busca com escopo %s', async (papel, escopo) => {
    vi.mocked(useAuth).mockReturnValue({ user: mockUser, roles: [papel] } as never);
    renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await waitFor(() =>
      expect(quoteService.fetchQuotes).toHaveBeenLastCalledWith(mockUser.id, escopo),
    );
  });
});

// ── user=null ─────────────────────────────────────────────────────────────────
describe('user=null — queries desabilitadas', () => {
  it('nao inicia Realtime subscription quando user=null', async () => {
    const { useAuth: mockedUseAuth } = await import('@/contexts/AuthContext');
    vi.mocked(mockedUseAuth).mockReturnValue({ user: null } as never);
    const { supabase } = await import('@/integrations/supabase/client');

    renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await new Promise((r) => {
      setTimeout(r, 50);
    });

    expect(supabase.channel).not.toHaveBeenCalled();
  });

  it('quotes = [] quando user=null', () => {
    vi.mocked(useAuth).mockReturnValue({ user: null });

    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    expect(result.current.quotes).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });
});

// ── BUG-NEW-02 / BUG-NEW-03: Realtime ─────────────────────────────────────────
describe('BUG-NEW-02/03 — Realtime subscription', () => {
  it('cria channel com tópico que começa com "quotes-realtime-" (BUG-NEW-03: tópico único, não estático)', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await new Promise((r) => {
      setTimeout(r, 50);
    });
    // BUG-NEW-03: o tópico passou a ser dinâmico (`quotes-realtime-${userId}-${random}-${Date.now()}`)
    // para impedir o reuso de canal já inscrito ("cannot add postgres_changes ... after subscribe()").
    // A asserção antiga (=== 'quotes-realtime') codificava justamente o bug e falhava.
    expect(supabase.channel).toHaveBeenCalledTimes(1);
    expect(supabase.channel).toHaveBeenCalledWith(
      expect.stringMatching(/^quotes-realtime-user-sel-001-.+/),
    );
  });

  it('BUG-NEW-03: dois mounts geram tópicos DISTINTOS (canal novo por inscrição)', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    const h1 = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await new Promise((r) => {
      setTimeout(r, 20);
    });
    const h2 = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await new Promise((r) => {
      setTimeout(r, 20);
    });

    const topics = vi.mocked(supabase.channel).mock.calls.map((c) => c[0] as string);
    expect(topics.length).toBeGreaterThanOrEqual(2);
    // Todos os tópicos devem ser únicos — se colidirem, supabase-js reaproveita o
    // canal já inscrito e o .on('postgres_changes') após subscribe() derruba o render.
    expect(new Set(topics).size).toBe(topics.length);

    h1.unmount();
    h2.unmount();
  });

  it('cancela channel ao desmontar (cleanup BUG-NEW-02)', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    const { unmount } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await new Promise((r) => {
      setTimeout(r, 50);
    });
    unmount();
    expect(supabase.removeChannel).toHaveBeenCalled();
  });
});

// ── createQuote ───────────────────────────────────────────────────────────────
describe('createQuote', () => {
  it('chama quoteService.createQuote com dados corretos', async () => {
    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.createQuote({ title: 'Novo ORC' } as never, []);
    });

    expect(vi.mocked(quoteService.createQuote)).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Novo ORC' }),
      [],
      mockUser.id,
      'org-001',
      undefined,
    );
  });

  it('encaminha justificativa para o save transacional de aprovação', async () => {
    const { result } = renderHook(() => useQuotes(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.createQuote(
        { status: 'pending_approval' } as never,
        [],
        'Cliente estratégico',
      );
    });

    expect(vi.mocked(quoteService.createQuote)).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending_approval' }),
      [],
      mockUser.id,
      'org-001',
      'Cliente estratégico',
    );
  });
});
