/**
 * O mesmo orçamento tem de dar o mesmo dinheiro em quatro lugares: o que é gravado
 * (calculateQuoteTotals), o resumo da tela, a proposta impressa da tela e o PDF exportado.
 */
import { render, renderHook, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposalHtmlTemplate } from '@/components/pdf/ProposalHtmlTemplate';
import { PropostaComercialTailwind } from '@/components/pdf/PropostaComercialTailwind';
import { QuoteTotalsSummary } from '@/components/quotes/QuoteTotalsSummary';
import { buildInsertPayload, calculateQuoteTotals } from '@/hooks/quotes/quoteHelpers';
import { applyNegotiationMarkup } from '@/hooks/quotes/quoteMarkup';
import type { Quote, QuoteItem } from '@/hooks/quotes/quoteTypes';
import { useQuoteViewData } from '../useQuoteViewData';

const fetchQuote = vi.fn();
vi.mock('@/hooks/quotes', () => ({
  useQuotes: () => ({
    fetchQuote,
    logQuoteHistory: vi.fn(),
    duplicateQuote: vi.fn(),
    deleteQuote: vi.fn(),
  }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/quotes/useQuoteIssuerCompany', () => ({
  useQuoteIssuerCompany: () => ({ issuer: null }),
}));
vi.mock('@/hooks/quotes/useQuoteSeller', () => ({
  useQuoteSeller: () => ({ name: 'Vendedor', email: 'vendedor@teste.invalid' }),
}));

const item = (
  name: string,
  quantity: number,
  unit_price: number,
  persTotals: number[] = [],
): QuoteItem => ({
  product_id: name,
  product_name: name,
  product_sku: name,
  color_name: 'Azul',
  quantity,
  unit_price,
  personalizations: persTotals.map((total_cost, i) => ({
    technique_name: 'Laser',
    location_name: `Face ${i + 1}`,
    total_cost,
  })),
});

interface Caso {
  nome: string;
  items: QuoteItem[];
  quote?: Partial<Quote>;
  subtotal: number;
  desconto: number;
  total: number;
  linhas: number[];
}

const CASOS: Caso[] = [
  {
    nome: '7,99 x 1',
    items: [item('A', 1, 7.99)],
    subtotal: 7.99,
    desconto: 0,
    total: 7.99,
    linhas: [7.99],
  },
  {
    nome: '7,99 x 3',
    items: [item('A', 3, 7.99)],
    subtotal: 23.97,
    desconto: 0,
    total: 23.97,
    linhas: [23.97],
  },
  {
    nome: '7,99 x 7',
    items: [item('A', 7, 7.99)],
    subtotal: 55.93,
    desconto: 0,
    total: 55.93,
    linhas: [55.93],
  },
  {
    nome: '7,99 x 1000',
    items: [item('A', 1000, 7.99)],
    subtotal: 7990,
    desconto: 0,
    total: 7990,
    linhas: [7990],
  },
  {
    nome: '7,99 x 7 com gravação de 12,50',
    items: [item('A', 7, 7.99, [12.5])],
    subtotal: 68.43,
    desconto: 0,
    total: 68.43,
    linhas: [68.43],
  },
  {
    nome: 'duas gravações no mesmo item',
    items: [item('A', 3, 7.99, [12.5, 0.99])],
    subtotal: 37.46,
    desconto: 0,
    total: 37.46,
    linhas: [37.46],
  },
  {
    nome: 'duas linhas com centavos quebrados',
    items: [item('A', 13, 7.99), item('B', 3, 0.1)],
    subtotal: 104.17,
    desconto: 0,
    total: 104.17,
    linhas: [103.87, 0.3],
  },
  {
    nome: 'desconto de 10%',
    items: [item('A', 7, 7.99)],
    quote: { discount_percent: 10 },
    subtotal: 55.93,
    desconto: 5.59,
    total: 50.34,
    linhas: [55.93],
  },
  {
    nome: 'desconto em reais e frete pré-negociado',
    items: [item('A', 3, 7.99)],
    quote: { discount_amount: 3.97, shipping_type: 'fob_pre', shipping_cost: 33.33 },
    subtotal: 23.97,
    desconto: 3.97,
    total: 53.33,
    linhas: [23.97],
  },
  {
    nome: 'margem de 13% arredonda no preço unitário, não no total',
    items: [item('A', 7, 1.01)],
    quote: { negotiation_markup_percent: 13 },
    subtotal: 7.98,
    desconto: 0,
    total: 7.98,
    linhas: [7.98],
  },
];

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const texto = (markup: string) =>
  new DOMParser().parseFromString(markup, 'text/html').body.textContent ?? '';

describe('dinheiro do orçamento entre gravação, tela e PDFs', () => {
  beforeEach(() => {
    fetchQuote.mockReset();
  });

  it.each(CASOS)('$nome', async ({ items, quote = {}, subtotal, desconto, total, linhas }) => {
    const totals = calculateQuoteTotals(quote, items);
    expect({
      subtotal: totals.subtotal,
      desconto: totals.discountAmount,
      total: totals.total,
    }).toEqual({ subtotal, desconto, total });

    const gravado = buildInsertPayload(
      { ...quote, client_name: 'Cliente', quote_number: '1/26' },
      'u1',
      'org',
      totals,
    );
    // Ao inserir os itens o banco grava o desconto em reais, também quando é percentual
    // (trg_quotes_recalc_from_items): é essa linha que a tela lê.
    const linha = { ...gravado, discount_amount: totals.discountAmount };
    fetchQuote.mockResolvedValue({ ...linha, id: 'q1', items });
    const { result } = renderHook(() => useQuoteViewData('q1'));
    await waitFor(() => expect(result.current.proposalData).not.toBeNull());
    const data = result.current.proposalData!;
    expect(data.subtotal).toBe(subtotal);
    expect(data.total).toBe(total);

    const tela = render(
      <QuoteTotalsSummary
        items={applyNegotiationMarkup(items, quote.negotiation_markup_percent)}
        discountPercent={linha.discount_percent ?? 0}
        discountAmount={linha.discount_amount ?? 0}
        shippingType={gravado.shipping_type ?? undefined}
        shippingCost={gravado.shipping_cost ?? 0}
      />,
    );
    expect(tela.getByTestId('summary-total').textContent).toBe(brl(total));
    if (desconto > 0) {
      expect(tela.getByTestId('summary-discount').textContent).toBe(`-${brl(desconto)}`);
    }

    for (const Pdf of [ProposalHtmlTemplate, PropostaComercialTailwind]) {
      const pdf = texto(renderToStaticMarkup(<Pdf data={data} />));
      for (const linha of linhas) expect(pdf, Pdf.displayName ?? Pdf.name).toContain(brl(linha));
      expect(pdf).toContain(`Subtotal:${brl(subtotal)}`);
      expect(pdf).toContain(`Total:${brl(total)}`);
      if (desconto > 0) expect(pdf).toContain(brl(desconto));
      for (const p of items.flatMap((i) => i.personalizations ?? [])) {
        expect(pdf).toContain(p.location_name);
      }
    }
  });
});
