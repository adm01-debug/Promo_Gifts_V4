/**
 * Testes — QuoteCrmSync (substituto do Bitrix24 no envio do orçamento)
 *
 * Invariantes:
 *   - recusa status final e orçamento sem itens sem chamar a RPC
 *   - sucesso: marca synced_to_bitrix, grava crm_deal_id, transiciona para sent
 *   - RPC ok:false / erro de RPC → lança e loga sync_error
 *   - falha de PDF não impede o envio (p_pdf_url null)
 *   - falha ao persistir o status não derruba o sucesso
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncQuoteToCrm } from '../QuoteCrmSync';
import type { Quote } from '@/hooks/quotes';
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: vi.fn() },
    from: vi.fn(),
  },
}));

vi.mock('@/lib/supabase-untyped', () => ({
  untypedRpc: vi.fn(),
}));

vi.mock('@/utils/proposalPdfReactGenerator', () => ({
  generateProposalPDFv2: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({
  logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const makeQuote = (overrides: Partial<Quote> = {}): Quote =>
  ({
    id: 'q-001',
    quote_number: 'ORC-001',
    status: 'pending',
    client_id: 'c-001',
    client_name: 'Cliente',
    client_company: 'Empresa',
    seller_id: 'seller-001',
    subtotal: 100,
    total: 100,
    discount_percent: 0,
    discount_amount: 0,
    shipping_cost: 0,
    items: [{ id: 'item-001', product_name: 'Produto', quantity: 1, unit_price: 100 }],
    ...overrides,
  }) as never;

const proposalData = { quoteNumber: 'ORC-001', items: [] } as never as ProposalTemplateData;

let updateEq: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.clearAllMocks();

  const { supabase } = await import('@/integrations/supabase/client');
  const { untypedRpc } = await import('@/lib/supabase-untyped');
  const { generateProposalPDFv2 } = await import('@/utils/proposalPdfReactGenerator');

  vi.mocked(generateProposalPDFv2).mockResolvedValue(
    new Blob(['pdf'], { type: 'application/pdf' }),
  );

  vi.mocked(supabase.storage.from).mockReturnValue({
    upload: vi.fn().mockResolvedValue({ error: null }),
    createSignedUrl: vi.fn().mockResolvedValue({
      data: { signedUrl: 'https://example.com/p.pdf?token=t' },
      error: null,
    }),
  } as never);

  updateEq = vi.fn().mockResolvedValue({ error: null });
  vi.mocked(supabase.from).mockReturnValue({
    update: vi.fn().mockReturnValue({ eq: updateEq }),
  } as never);

  vi.mocked(untypedRpc).mockResolvedValue({
    data: { ok: true, deal_id: 'deal-1', deal_number: 42, stage: 'proposal_sent', status: 'open' },
    error: null,
  } as never);
});

describe('syncQuoteToCrm', () => {
  it('envia ao CRM e marca o orçamento como sincronizado', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');
    const { supabase } = await import('@/integrations/supabase/client');
    const { toast } = await import('sonner');
    const logQuoteHistory = vi.fn().mockResolvedValue(undefined);

    const result = await syncQuoteToCrm({
      quote: makeQuote(),
      proposalData,
      logQuoteHistory,
    });

    expect(untypedRpc).toHaveBeenCalledWith('fn_sync_quote_to_crm', {
      p_quote_id: 'q-001',
      p_pdf_url: 'https://example.com/p.pdf?token=t',
    });
    expect(result.success).toBe(true);
    expect(result.updatedQuote).toEqual({
      status: 'sent',
      crm_deal_id: 'deal-1',
      synced_to_bitrix: true,
    });
    expect(supabase.from).toHaveBeenCalledWith('quotes');
    expect(updateEq).toHaveBeenCalledWith('id', 'q-001');
    const updateArg = vi.mocked(supabase.from).mock.results[0].value.update.mock.calls[0][0];
    expect(updateArg).toEqual({ status: 'sent', synced_to_bitrix: true });
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
    expect(logQuoteHistory).toHaveBeenCalledWith(
      'q-001',
      'sync_success',
      expect.stringContaining('CRM Promo'),
      expect.objectContaining({ newValue: 'deal-1' }),
    );
  });

  it('recusa status final sem chamar a RPC', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');

    const result = await syncQuoteToCrm({
      quote: makeQuote({ status: 'converted' }),
      proposalData,
      logQuoteHistory: vi.fn().mockResolvedValue(undefined),
    });

    expect(result.success).toBe(false);
    expect(untypedRpc).not.toHaveBeenCalled();
  });

  it('recusa orçamento sem itens', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');

    const result = await syncQuoteToCrm({
      quote: makeQuote({ items: [] }),
      proposalData,
      logQuoteHistory: vi.fn().mockResolvedValue(undefined),
    });

    expect(result.success).toBe(false);
    expect(untypedRpc).not.toHaveBeenCalled();
  });

  it('lança e loga sync_error quando a RPC nega permissão', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');
    vi.mocked(untypedRpc).mockResolvedValue({
      data: { ok: false, code: 'SEM_PERMISSAO', error: 'Sem permissão' },
      error: null,
    } as never);
    const logQuoteHistory = vi.fn().mockResolvedValue(undefined);

    await expect(
      syncQuoteToCrm({ quote: makeQuote(), proposalData, logQuoteHistory }),
    ).rejects.toThrow('Sem permissão');
    expect(logQuoteHistory).toHaveBeenCalledWith(
      'q-001',
      'sync_error',
      expect.stringContaining('Sem permissão'),
    );
  });

  it('lança quando a RPC retorna erro de transporte', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');
    vi.mocked(untypedRpc).mockResolvedValue({
      data: null,
      error: { message: 'boom' },
    } as never);

    await expect(
      syncQuoteToCrm({
        quote: makeQuote(),
        proposalData,
        logQuoteHistory: vi.fn().mockResolvedValue(undefined),
      }),
    ).rejects.toThrow('boom');
  });

  it('lança e loga sync_error quando a RPC retorna resposta inesperada', async () => {
    const { untypedRpc } = await import('@/lib/supabase-untyped');
    vi.mocked(untypedRpc).mockResolvedValue({
      data: { ok: 'sim' },
      error: null,
    } as never);
    const logQuoteHistory = vi.fn().mockResolvedValue(undefined);

    await expect(
      syncQuoteToCrm({ quote: makeQuote(), proposalData, logQuoteHistory }),
    ).rejects.toThrow('Resposta inesperada do servidor ao enviar ao CRM Promo.');
    expect(logQuoteHistory).toHaveBeenCalledWith(
      'q-001',
      'sync_error',
      expect.stringContaining('resposta inesperada'),
    );
  });

  it('segue sem pdf_url quando a geração do PDF falha', async () => {
    const { generateProposalPDFv2 } = await import('@/utils/proposalPdfReactGenerator');
    const { untypedRpc } = await import('@/lib/supabase-untyped');
    vi.mocked(generateProposalPDFv2).mockRejectedValue(new Error('pdf quebrado'));

    const result = await syncQuoteToCrm({
      quote: makeQuote(),
      proposalData,
      logQuoteHistory: vi.fn().mockResolvedValue(undefined),
    });

    expect(result.success).toBe(true);
    expect(untypedRpc).toHaveBeenCalledWith('fn_sync_quote_to_crm', {
      p_quote_id: 'q-001',
      p_pdf_url: null,
    });
  });

  it('mantém sucesso mesmo quando o update de status falha', async () => {
    const { toast } = await import('sonner');
    updateEq.mockResolvedValue({ error: { message: 'rls' } });

    const result = await syncQuoteToCrm({
      quote: makeQuote(),
      proposalData,
      logQuoteHistory: vi.fn().mockResolvedValue(undefined),
    });

    expect(result.success).toBe(true);
    expect(result.updatedQuote).toEqual({ synced_to_bitrix: true, crm_deal_id: 'deal-1' });
    expect(vi.mocked(toast.warning)).toHaveBeenCalled();
  });

  it('não muda o status quando o orçamento já está em sent', async () => {
    const { supabase } = await import('@/integrations/supabase/client');

    const result = await syncQuoteToCrm({
      quote: makeQuote({ status: 'sent' }),
      proposalData,
      logQuoteHistory: vi.fn().mockResolvedValue(undefined),
    });

    expect(supabase.from).not.toHaveBeenCalled();
    expect(result.updatedQuote).toEqual({ synced_to_bitrix: true, crm_deal_id: 'deal-1' });
  });
});