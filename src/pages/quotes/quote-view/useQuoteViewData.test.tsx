import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calculateQuoteTotals } from '@/hooks/quotes/quoteHelpers';
import { QUOTE_VIEW_LOAD_TIMEOUT_MS, useQuoteViewData } from './useQuoteViewData';

const { fetchQuote, toastError } = vi.hoisted(() => ({
  fetchQuote: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => ({
    fetchQuote,
    logQuoteHistory: vi.fn(),
    duplicateQuote: vi.fn(),
    deleteQuote: vi.fn(),
  }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, profile: null }),
}));

vi.mock('@/hooks/quotes/useQuoteIssuerCompany', () => ({
  useQuoteIssuerCompany: () => ({ issuer: null }),
}));
vi.mock('@/hooks/quotes/useQuoteSeller', () => ({
  useQuoteSeller: () => ({ name: 'Vendedor', email: undefined }),
}));

vi.mock('@/lib/crm-db', () => ({
  selectCrmById: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: toastError,
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/utils/proposalPdfReactGenerator', () => ({
  generateProposalPDFv2: vi.fn(),
  downloadPDF: vi.fn(),
}));

describe('useQuoteViewData', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchQuote.mockReset();
    toastError.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('encerra o loading e oferece erro recuperável quando a leitura trava', async () => {
    fetchQuote.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useQuoteViewData('00000000-0000-0000-0000-000000000000'));

    expect(result.current.isLoadingQuote).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(QUOTE_VIEW_LOAD_TIMEOUT_MS);
    });

    expect(result.current.isLoadingQuote).toBe(false);
    expect(result.current.quote).toBeNull();
    expect(result.current.quoteLoadError).toMatch(/8 segundos/i);
    expect(toastError).toHaveBeenCalledWith(
      'Não foi possível carregar o orçamento',
      expect.objectContaining({ description: expect.stringMatching(/tente novamente/i) }),
    );
  });

  it('não deixa a tela carregando quando a rota não tem id', () => {
    const { result } = renderHook(() => useQuoteViewData(undefined));

    expect(result.current.isLoadingQuote).toBe(false);
    expect(fetchQuote).not.toHaveBeenCalled();
  });
});

describe('useQuoteViewData: mesmo dinheiro na tela, na lista e no cálculo', () => {
  const itens = [
    {
      product_id: 'p1',
      product_name: 'Caneca',
      quantity: 7,
      unit_price: 1.01,
      personalizations: [{ technique_id: 't', total_cost: 80.33 }],
    },
  ];
  const base = {
    id: '00000000-0000-0000-0000-000000000001',
    quote_number: 'ORC-1',
    status: 'draft',
    negotiation_markup_percent: 13,
    discount_percent: 5,
    shipping_type: 'fob_pre',
    shipping_cost: 30,
    items: itens,
  };

  const abrir = async (quote: Record<string, unknown>) => {
    fetchQuote.mockReset().mockResolvedValue(quote);
    const view = renderHook(() => useQuoteViewData(base.id));
    await waitFor(() => expect(view.result.current.proposalData).not.toBeNull());
    return view.result.current.proposalData;
  };

  it('sem total gravado, a proposta calcula o mesmo que o orçamento grava', async () => {
    const esperado = calculateQuoteTotals(base, itens);
    const proposta = await abrir(base);

    expect(proposta?.subtotal).toBeCloseTo(esperado.subtotal, 2);
    expect(proposta?.total).toBeCloseTo(esperado.total, 2);
  });

  it('com total gravado, a proposta mostra o número que a lista mostra', async () => {
    const proposta = await abrir({
      ...base,
      subtotal: 98.93,
      discount_amount: 4.95,
      total: 123.98,
    });

    expect(proposta?.total).toBe(123.98);
    expect(proposta?.subtotal).toBe(98.93);
    expect(proposta?.discount).toBe(4.95);
  });
});
