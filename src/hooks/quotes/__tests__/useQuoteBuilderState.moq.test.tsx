/**
 * MOQ do fornecedor: enviar a proposta com item abaixo da quantidade mínima
 * tem de bloquear (o fornecedor não produz) e apontar o item. Rascunho continua
 * liberado.
 */
import { render, act, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type * as QuotesHooks from '@/hooks/quotes';

let mockState: unknown = null;
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ state: mockState, pathname: '/orcamentos/novo' }),
  useParams: () => ({ id: undefined }),
  useSearchParams: () => [new URLSearchParams()],
}));
const toastError = vi.hoisted(() => vi.fn());
const createQuote = vi.hoisted(() => vi.fn());
const updateQuote = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    error: toastError,
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    message: vi.fn(),
  }),
}));
vi.mock('@/lib/telemetry/quoteHandoffTelemetry', () => ({ trackQuoteHandoff: vi.fn() }));
vi.mock('@/hooks/quotes', async (orig) => {
  const actual = await orig<typeof QuotesHooks>();
  return {
    ...actual,
    useQuotes: () => ({
      createQuote,
      updateQuote,
      fetchQuote: vi.fn(),
      isLoading: false,
    }),
    useSellerDiscountLimits: () => ({
      myLimit: 50,
      myApprovalThreshold: 50,
      myBlockingThreshold: null,
    }),
  };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  TooltipContent: () => null,
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { useQuoteBuilderState } from '@/hooks/quotes/useQuoteBuilderState';

let latest: ReturnType<typeof useQuoteBuilderState> | null = null;
function Harness() {
  latest = useQuoteBuilderState();
  return null;
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Harness />
    </QueryClientProvider>,
  );
}

const belowMinItem = {
  product_id: 'p1',
  product_name: 'Caneca Porcelana',
  product_sku: 'CAN-1',
  quantity: 10,
  min_quantity: 50,
  unit_price: 12,
  personalizations: [],
};
const okItem = { ...belowMinItem, quantity: 50 };

function fillRequiredFields() {
  const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  act(() => {
    latest!.setClientId('client-1');
    latest!.setContactId('contact-1');
    latest!.setPaymentMethod('pix');
    latest!.setPaymentTerms('50% entrada');
    latest!.setDeliveryTime('30 dias');
    latest!.setShippingType('cif');
    latest!.setValidUntil(future);
  });
  // Preenche o estado de itens via handoff exposto pelo próprio hook.
  act(() => {
    latest!.setItems([belowMinItem]);
  });
}

beforeEach(() => {
  latest = null;
  mockState = null;
  localStorage.clear();
  toastError.mockClear();
  createQuote.mockClear();
  updateQuote.mockClear();
});
afterEach(() => cleanup());

describe('MOQ no envio do orçamento', () => {
  it('bloqueia "enviar" quando a quantidade fica abaixo do mínimo do fornecedor', async () => {
    mount();
    fillRequiredFields();

    await act(async () => {
      await latest!.handleSaveQuote('pending_approval');
    });

    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining('Quantidade mínima do fornecedor não atendida'),
    );
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('mínimo 50'));
    expect(createQuote).not.toHaveBeenCalled();
    expect(updateQuote).not.toHaveBeenCalled();
  });

  it('rascunho continua liberado com quantidade abaixo do mínimo', async () => {
    mount();
    fillRequiredFields();

    await act(async () => {
      await latest!.handleSaveQuote('draft');
    });

    expect(toastError).not.toHaveBeenCalledWith(
      expect.stringContaining('Quantidade mínima do fornecedor não atendida'),
    );
  });

  it('não bloqueia quando a quantidade atende ao mínimo', async () => {
    mount();
    fillRequiredFields();
    act(() => {
      latest!.setItems([okItem]);
    });

    await act(async () => {
      await latest!.handleSaveQuote('pending_approval');
    });

    expect(toastError).not.toHaveBeenCalledWith(
      expect.stringContaining('Quantidade mínima do fornecedor não atendida'),
    );
  });

  it('validateStep("items") também barra o avanço com quantidade abaixo do mínimo', () => {
    mount();
    fillRequiredFields();

    let result = true;
    act(() => {
      result = latest!.validateStep('items');
    });

    expect(result).toBe(false);
    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining('Quantidade mínima do fornecedor não atendida'),
    );
  });
});
