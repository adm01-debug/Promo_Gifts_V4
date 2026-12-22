import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Quote } from '@/hooks/quotes/quoteTypes';
import type { ProposalTemplateData } from '@/components/pdf/ProposalHtmlTemplate';

const mocks = vi.hoisted(() => ({
  pdf: vi.fn(), download: vi.fn(), upload: vi.fn(), signedUrl: vi.fn(),
  storageFrom: vi.fn(), invoke: vi.fn(), from: vi.fn(), update: vi.fn(), eq: vi.fn(),
  success: vi.fn(), warning: vi.fn(), error: vi.fn(), warnLog: vi.fn(), errorLog: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: mocks.storageFrom },
    from: mocks.from,
  },
}));
// A chamada da edge passa pelo wrapper SSOT `invokeEdge` — nao por
// supabase.functions.invoke. O mock fica na fronteira real, igual ao resto da suite
// (ex. tests/components/kit-builder/KitAIPromptDialog.test.tsx:13).
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: mocks.invoke,
  newIdempotencyKey: () => 'idem-test-key',
}));
vi.mock('@/utils/proposalPdfReactGenerator', () => ({ generateProposalPDFv2: mocks.pdf, downloadPDF: mocks.download }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, warning: mocks.warning, error: mocks.error } }));
vi.mock('@/lib/logger', () => ({ logger: { warn: mocks.warnLog, error: mocks.errorLog } }));
vi.mock('@/lib/telemetry/quoteStatusTelemetry', () => ({ logInvalidStatusTransition: vi.fn() }));

import { buildWhatsAppUrl, calcPersTotal, formatCNPJ, formatCurrency, handleDownloadPDF } from '@/pages/quotes/quote-view/QuoteActionHandlers';
import { syncQuoteToPromoChampions } from '@/pages/quotes/quote-view/QuotePromoChampionsSync';

const QUOTE_ID = '11111111-1111-4111-8111-111111111111';
const proposal: ProposalTemplateData = {
  quoteNumber: 'ORC 001', date: '2026-11-10', validUntil: '2026-12-01',
  client: { name: 'Cliente' }, seller: { name: 'Vendedor' }, items: [], subtotal: 100, total: 100,
};
const pdf = new Blob(['test PDF'], { type: 'application/pdf' });
function quote(overrides: Partial<Quote> = {}): Quote {
  return {
    id: QUOTE_ID, quote_number: 'ORC 001', client_id: 'client-1', status: 'pending',
    subtotal: 100, discount_percent: 0, discount_amount: 0, total: 100,
    shipping_type: 'fob_pre', shipping_cost: 12.5,
    items: [{ product_id: 'product-1', product_name: 'Caneca', quantity: 10, unit_price: 10 }],
    ...overrides,
  };
}
async function run(current = quote(), email: string | undefined = 'seller@example.test') {
  const history = vi.fn<(id: string, action: string, description: string, meta?: Record<string, unknown>) => Promise<void>>().mockResolvedValue();
  const result = await syncQuoteToPromoChampions({ quote: current, userEmail: email, logQuoteHistory: history });
  return { result, history };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.pdf.mockResolvedValue(pdf);
  mocks.upload.mockResolvedValue({ error: null });
  mocks.signedUrl.mockResolvedValue({ data: { signedUrl: 'https://files.example.test/proposal.pdf' }, error: null });
  mocks.storageFrom.mockReturnValue({ upload: mocks.upload, createSignedUrl: mocks.signedUrl });
  // Cadeia do CAS: .update().eq('id').eq('status').select('id') → { data, error }.
  mocks.eq.mockImplementation(() => ({
    eq: mocks.eq,
    select: () => Promise.resolve({ data: [{ id: QUOTE_ID }], error: null }),
  }));
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.from.mockReturnValue({ update: mocks.update });
  // envelope de sucesso real da edge: supabase/functions/quote-sync-promo-champions.
  mocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
});

describe('root quote synchronization (Promo Champions)', () => {
  it('envia o orçamento à edge e marca o status como sent pelo caminho único', async () => {
    const { result, history } = await run();

    expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith('quote-sync-promo-champions', {
      idempotencyKey: expect.any(String),
      body: expect.objectContaining({ quote_id: QUOTE_ID, seller_email: 'seller@example.test' }),
    });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ status: 'sent' });
    expect(mocks.eq.mock.calls).toEqual([['id', QUOTE_ID], ['status', 'pending']]);
    expect(history).toHaveBeenCalledWith(QUOTE_ID, 'sync_started', 'Sincronização com Promo Champions iniciada');
    expect(history).toHaveBeenLastCalledWith(QUOTE_ID, 'sync_success', 'Orçamento enviado ao Promo Champions', {
      metadata: { correlation_key: expect.any(String) },
      newValue: 'sent',
    });
    expect(mocks.success).toHaveBeenCalledWith('Orçamento enviado ao Promo Champions!');
    expect(mocks.warning).not.toHaveBeenCalled();
    expect(result).toEqual({ success: true, updatedQuote: { status: 'sent' } });
  });

  it.each(['draft', 'pending', 'expired'] as const)(
    'status %s transiciona para sent',
    async (status) => {
      const { result } = await run(quote({ status }));
      expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ status: 'sent' });
      expect(result.updatedQuote).toEqual({ status: 'sent' });
    },
  );

  it.each(['approved', 'converted', 'cancelled', 'sent', 'viewed'] as const)(
    'status %s não reescreve o status (sem transição válida)',
    async (status) => {
      const { result, history } = await run(quote({ status }));
      expect(mocks.update).not.toHaveBeenCalled();
      expect(result.updatedQuote).toBeUndefined();
      expect(history).toHaveBeenLastCalledWith(QUOTE_ID, 'sync_success', 'Orçamento enviado ao Promo Champions', {
        metadata: { correlation_key: expect.any(String) },
      });
    },
  );

  it('orçamento sem id não chama a edge', async () => {
    const result = await syncQuoteToPromoChampions({ quote: quote({ id: undefined }), logQuoteHistory: vi.fn() });
    expect(result).toEqual({ success: false });
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith('Orçamento sem identificador válido');
  });

  it.each([
    { data: null, error: { message: 'Transport denied' }, expected: 'Transport denied' },
    { data: { ok: false, error: 'Business denied' }, error: null, expected: 'Business denied' },
    { data: { ok: false }, error: null, expected: 'Erro desconhecido' },
  ])('propaga "$expected" e nunca marca enviado', async (response) => {
    mocks.invoke.mockResolvedValue(response);
    await expect(run()).rejects.toThrow(response.expected);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it('grava sync_error quando a edge recusa a operação', async () => {
    mocks.invoke.mockResolvedValue({ data: { ok: false, error: 'Denied' }, error: null });
    await expect(run()).rejects.toThrow('Denied');
    const history = vi.fn().mockResolvedValue(undefined);
    await expect(syncQuoteToPromoChampions({ quote: quote(), logQuoteHistory: history })).rejects.toThrow('Denied');
    expect(history.mock.calls.map(call => call.slice(0, 3))).toEqual([
      [QUOTE_ID, 'sync_started', 'Sincronização com Promo Champions iniciada'],
      [QUOTE_ID, 'sync_error', 'Falha ao sincronizar com Promo Champions: Denied'],
    ]);
  });

  it('sucesso remoto é preservado quando a escrita local do status falha', async () => {
    mocks.eq.mockRejectedValue(new Error('local update unavailable'));
    const { result } = await run();
    expect(mocks.warning).toHaveBeenCalledWith('Enviado ao Promo Champions, mas o status não foi atualizado para Enviado');
    expect(mocks.warnLog).toHaveBeenCalledWith('sync_status_update_failed', expect.objectContaining({ quoteId: QUOTE_ID }));
    expect(mocks.success).toHaveBeenCalledWith('Orçamento enviado ao Promo Champions!');
    expect(result).toEqual({ success: true, updatedQuote: undefined });
  });
});

describe('root PDF and message helpers', () => {
  it.each([{ data: null, current: quote() }, { data: proposal, current: null }])('does nothing for an absent PDF input', async ({ data, current }) => {
    await handleDownloadPDF(data, current);
    expect(mocks.pdf).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it.each([
    { status: 'draft' as const, quote_number: 'ORC \t001', filename: 'proposta-ORC001.pdf' },
    { status: 'sent' as const, quote_number: undefined, filename: 'proposta-sem-numero.pdf' },
  ])('downloads generated $status proposal using $filename', async ({ status, quote_number: quoteNumber, filename }) => {
    await handleDownloadPDF(proposal, quote({ status, quote_number: quoteNumber }));
    expect(mocks.pdf).toHaveBeenCalledWith(proposal, { isDraft: status === 'draft' });
    expect(mocks.download).toHaveBeenCalledExactlyOnceWith(pdf, filename);
    expect(mocks.success).toHaveBeenCalledWith('PDF gerado com sucesso!');
  });
  it('propagates a PDF failure without download or success notification', async () => {
    mocks.pdf.mockRejectedValue(new Error('PDF failed'));
    await expect(handleDownloadPDF(proposal, quote())).rejects.toThrow('PDF failed');
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it.each([undefined, '', '(11) 99999-1234'])('encodes WhatsApp text and normalizes phone %s', clientPhone => {
    const approval = 'https://example.test/approve?id=1&token=a+b';
    const url = new URL(buildWhatsAppUrl(quote({ client_phone: clientPhone, valid_until: '2026-12-01T12:00:00Z' }), approval));
    expect(url.origin).toBe('https://wa.me');
    expect(url.pathname).toBe(clientPhone ? '/5511999991234' : '/');
    expect(url.searchParams.get('text')).toContain('📋 *Proposta Comercial ORC 001*');
    expect(url.searchParams.get('text')).toContain('📅 Válida até: 01/12/2026');
    // O texto deixou de prometer aprovacao: /orcamentos/:id e rota protegida e o
    // portal publico foi descontinuado pelo PO em 07/05 (FT-022). Ver a decisao
    // em src/pages/quotes/quote-view/QuoteActionHandlers.ts:48-55.
    expect(url.searchParams.get('text')).toContain(`🔗 Link da proposta: ${approval}`);
    expect(url.searchParams.get('text')).not.toContain('Aprovar proposta');
  });
  it('omits optional validity/approval lines while preserving zero value', () => {
    const url = new URL(buildWhatsAppUrl(quote({ total: 0, quote_number: undefined }), null));
    const text = url.searchParams.get('text');
    expect(text).toContain(formatCurrency(0));
    expect(text).not.toContain('Válida até');
    expect(text).not.toContain('Aprovar proposta');
  });
  it.each([
    { total: 10, quantity: 0, expected: 10 }, { total: 10, quantity: -1, expected: 10 },
  ])('rounds personalization per unit: $total / $quantity', ({ total, quantity, expected }) => {
    expect(calcPersTotal(total, quantity)).toBe(expected);
  });
  it.each([
    ['12345678000195', '12.345.678/0001-95'], ['12.345.678/0001-95', '12.345.678/0001-95'],
    ['123', '123'], ['', ''],
  ])('formats only complete CNPJ %s', (input, expected) => expect(formatCNPJ(input)).toBe(expected));
});
