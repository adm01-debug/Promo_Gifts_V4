import { describe, it, expect, vi, beforeEach } from 'vitest';

const { warnMock } = vi.hoisted(() => ({ warnMock: vi.fn() }));

vi.mock('@/lib/telemetry/structuredLogger', () => ({
  createClientLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: warnMock,
    error: vi.fn(),
    child: vi.fn(),
    headers: () => ({}),
    scope: 'test',
    requestId: 'test',
  }),
}));

import { quoteService } from '@/services/quoteService';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

vi.mock('@/hooks/common/useTransactionalEmail', () => ({
  sendTransactionalEmail: vi.fn(() => Promise.resolve()),
}));

function mockSelectSingle(data: unknown, error: unknown = null) {
  return {
    select: () => ({
      eq: () => ({ single: () => Promise.resolve({ data, error }) }),
    }),
  };
}

function mockUpdate(
  error: unknown = null,
  rows: { id: string }[] = [{ id: 'row-1' }],
) {
  return {
    update: () => ({
      eq: () => ({ eq: () => ({ select: () => Promise.resolve({ data: rows, error }) }) }),
    }),
  };
}

describe('quoteService.updateQuoteStatus — telemetria de transições inválidas', () => {
  beforeEach(() => {
    warnMock.mockClear();
    vi.clearAllMocks();
  });

  it('emite quote_status_transition_blocked (not_allowed_by_config) ao tentar draft→expired', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase.from as any).mockReturnValueOnce(
      mockSelectSingle({
        status: 'draft',
        client_email: null,
        client_name: null,
        quote_number: '001/26',
        total: 0,
        valid_until: null,
      }),
    );

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      quoteService.updateQuoteStatus('q-1', 'expired' as any),
    ).rejects.toThrow(/Transição de status inválida/);

    expect(warnMock).toHaveBeenCalledWith(
      'quote_status_transition_blocked',
      expect.objectContaining({
        quote_id: 'q-1',
        from_status: 'draft',
        to_status: 'expired',
        reason: 'not_allowed_by_config',
        source: 'service',
      }),
    );
  });

  // Decisão do dono (13/12/2026): approved/rejected/converted só o Promo
  // Champions grava — o serviço recusa antes de ler ou escrever no banco.
  it.each(['approved', 'rejected', 'converted'] as const)(
    'recusa gravar %s no Gifts sem tocar no banco',
    async (status) => {
      await expect(quoteService.updateQuoteStatus('q-x', status)).rejects.toThrow(
        /Aprovação e pedido ficam no Promo Champions/,
      );
      expect(supabase.from).not.toHaveBeenCalled();
    },
  );

  it('emite quote_status_transition_blocked (db_check_violation) quando o banco rejeita com 23514', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fromMock = supabase.from as any;
    fromMock.mockReturnValueOnce(
      mockSelectSingle({
        status: 'draft',
        client_email: null,
        client_name: null,
        quote_number: '001/26',
        total: 0,
        valid_until: null,
      }),
    );
    // Transição draft→pending é válida no FE, mas simulamos rejeição do CHECK.
    fromMock.mockReturnValueOnce(
      mockUpdate({
        code: '23514',
        message: 'new row for relation "quotes" violates check constraint "valid_quote_status"',
        hint: null,
      }),
    );

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      quoteService.updateQuoteStatus('q-2', 'pending' as any),
    ).rejects.toThrow(/rejeitado pela constraint valid_quote_status/);

    expect(warnMock).toHaveBeenCalledWith(
      'quote_status_transition_blocked',
      expect.objectContaining({
        quote_id: 'q-2',
        from_status: 'draft',
        to_status: 'pending',
        reason: 'db_check_violation',
        source: 'db',
        db_error: expect.objectContaining({ code: '23514', constraint: 'valid_quote_status' }),
      }),
    );
  });

  it('trata 0 linhas afetadas como conflito (CAS perdido entre leitura e escrita)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fromMock = supabase.from as any;
    fromMock.mockReturnValueOnce(
      mockSelectSingle({
        status: 'draft',
        client_email: null,
        client_name: null,
        quote_number: '001/26',
        total: 0,
        valid_until: null,
      }),
    );
    // CAS: nenhuma linha casou com `status = 'draft'`.
    fromMock.mockReturnValueOnce(mockUpdate(null, []));

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      quoteService.updateQuoteStatus('q-cas', 'pending' as any),
    ).rejects.toThrow(/mudou enquanto você editava/);

    expect(warnMock).toHaveBeenCalledWith(
      'quote_status_transition_blocked',
      expect.objectContaining({
        quote_id: 'q-cas',
        from_status: 'draft',
        to_status: 'pending',
        reason: 'concurrent_change',
        source: 'db',
      }),
    );
  });

  it('NÃO emite telemetria quando a transição é válida e o banco aceita', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fromMock = supabase.from as any;
    fromMock.mockReturnValueOnce(
      mockSelectSingle({
        status: 'draft',
        client_email: null,
        client_name: null,
        quote_number: '001/26',
        total: 0,
        valid_until: null,
      }),
    );
    fromMock.mockReturnValueOnce(mockUpdate(null));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await quoteService.updateQuoteStatus('q-3', 'pending' as any);

    expect(warnMock).not.toHaveBeenCalledWith(
      'quote_status_transition_blocked',
      expect.anything(),
    );
  });
});
