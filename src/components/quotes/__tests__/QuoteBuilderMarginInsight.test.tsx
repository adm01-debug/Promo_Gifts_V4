import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuoteBuilderSummaryPricing } from '../QuoteBuilderSummaryPricing';
import type { QuoteItem } from '@/hooks/quotes';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'seller-1' } }),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderPricing(props: Partial<React.ComponentProps<typeof QuoteBuilderSummaryPricing>>) {
  return render(
    <QueryClientProvider client={queryClient}>
      <QuoteBuilderSummaryPricing
        items={[
          { id: '1', product_name: 'Item', quantity: 1, unit_price: 1000 } as unknown as QuoteItem,
        ]}
        discountType="percent"
        discountValue={10}
        setDiscountValue={() => {}}
        discountAmount={100}
        presentedSubtotal={1000}
        handleDiscountTypeChange={() => {}}
        isDiscountExceeded={false}
        maxApprovalPercent={20}
        isDiscountBeyondApproval={false}
        maxDiscountPercent={20}
        formatCurrency={(v: number) => `R$ ${v.toFixed(2)}`}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe('MarginInsightBadge no resumo do orçamento', () => {
  it('mostra margem aparente vs real quando há markup de negociação', () => {
    renderPricing({
      negotiationMarkup: 10,
      setNegotiationMarkup: () => {},
      realSubtotal: 1000,
      realDiscountPercent: 18.2,
      currentMarginPercent: 10,
    });

    const matches = screen.getAllByText((_, el) => {
      const text = el?.textContent ?? '';
      return text.includes('Aparente 10.0%') && text.includes('Real 18.2%');
    });
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.some((el) => el.textContent?.includes('Aparente 10.0%'))).toBe(true);
  });

  it('não entra em modo dual sem markup de negociação', () => {
    renderPricing({ negotiationMarkup: 0, realSubtotal: 1000, realDiscountPercent: 18.2 });

    expect(screen.queryByText((t) => t.includes('Aparente'))).not.toBeInTheDocument();
  });

  describe('selo contra a mediana do vendedor', () => {
    beforeEach(() => queryClient.setQueryData(['seller-margin-median', 'seller-1'], 40));

    it('não aparece sem custo, nem quando o campo de markup está na tela', () => {
      renderPricing({
        negotiationMarkup: 0,
        setNegotiationMarkup: () => {},
        realSubtotal: 1000,
        currentMarginPercent: null,
      });
      expect(screen.queryByText(/pp vs mediana/)).not.toBeInTheDocument();
    });

    it('aparece uma vez quando há margem calculada', () => {
      renderPricing({
        negotiationMarkup: 0,
        setNegotiationMarkup: () => {},
        realSubtotal: 1000,
        currentMarginPercent: 50,
      });
      expect(screen.getAllByText(/\+10\.0pp vs mediana/)).toHaveLength(1);
    });
  });
});
