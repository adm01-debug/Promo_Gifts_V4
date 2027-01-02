import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const s = vi.hoisted(() => ({ mock: true }));

vi.mock('@tanstack/react-query', async (orig) => ({
  ...(await orig<object>()),
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    isLoading: false,
    data:
      queryKey[0] === 'bi-lookalikes'
        ? {
            lookalikeCount: 3,
            products: [
              {
                product_id: 'p1',
                product_name: 'Caneca',
                frequency_percent: 10,
                avg_unit_price: 10,
              },
            ],
          }
        : [],
  }),
}));
vi.mock('@/hooks/bi/useClientCategoryAffinity', () => {
  const cat = {
    slug: 'garrafas',
    label: 'Garrafas',
    revenueSharePct: 50,
    topProducts: [{ productId: 'p0', productName: 'Garrafa' }],
  };
  return {
    useClientCategoryAffinity: () => ({
      isMock: s.mock,
      isLoading: false,
      categories: [cat],
      favorite: cat,
    }),
  };
});
vi.mock('@/hooks/bi/useClientAffinity', () => ({
  useClientAffinity: () => ({
    isLoading: false,
    data: { isMock: s.mock, categories: [], topProducts: [] },
  }),
}));
vi.mock('@/hooks/bi/useClientBI', () => ({
  useClientBI: () => ({ isMock: s.mock, ltv: 0, ordersCount: 0, avgTicket: 0, recentOrders: [] }),
}));
vi.mock('@/hooks/bi/useClientHealthScore', () => ({
  useClientHealthScore: () => ({
    score: 50,
    tier: 'attention',
    crossZoneInsight: '',
    scriptHint: '',
    shareOfWalletPct: 0,
    potentialRevenue: 0,
    potentialUntappedBRL: 0,
    breakdown: [],
  }),
}));
vi.mock('@/hooks/bi/useIndustryTrends', () => ({
  useIndustryTrends: () => ({ isLoading: false, data: { isMock: s.mock, trends: [] } }),
}));
vi.mock('@/hooks/bi/useIndustryCategoryTrends', () => ({
  useIndustryCategoryTrends: () => ({ isMock: s.mock, categories: [] }),
}));
vi.mock('@/hooks/bi/useClientSeasonality', () => ({
  useClientSeasonality: () => ({ isMock: s.mock, insight: '' }),
}));
vi.mock('@/hooks/bi/useClientVsIndustry', () => ({
  useClientVsIndustry: () => ({
    isLoading: false,
    isMock: s.mock,
    hasEnoughSample: true,
    sampleSize: 24,
    daysWindow: 90,
    metrics: [],
    insight: '',
  }),
}));
vi.mock('@/hooks/bi/useChurnRisk', () => ({
  useChurnRisk: () => ({
    atRisk: true,
    severity: 'high',
    daysSinceLastOrder: 200,
    reason: '',
  }),
}));
vi.mock('@/contexts/BICategoryFocusContext', () => ({
  useBICategoryFocus: () => ({ focusedSlug: null, setFocusedSlug: vi.fn() }),
}));

import { BundleSuggestions } from '../BundleSuggestions';
import { ClientLookalikes } from '../ClientLookalikes';
import { ClientVsIndustryComparison } from '../ClientVsIndustryComparison';
import { BIBriefingMode } from '../BIBriefingMode';
import { ExecutiveSummaryButton } from '../ExecutiveSummaryButton';
import { ChurnRiskBanner } from '../ChurnRiskBanner';

const aviso = () => screen.queryByTestId('bi-dados-simulados');
const props = { clientId: 'c1', clientName: 'Cliente Teste', ramoAtividade: 'Varejo' };

const telas = [
  ['BundleSuggestions', () => <BundleSuggestions clientId="c1" />],
  ['ClientLookalikes', () => <ClientLookalikes {...props} />],
  ['ClientVsIndustryComparison', () => <ClientVsIndustryComparison {...props} />],
  ['BIBriefingMode', () => <BIBriefingMode {...props} open onOpenChange={vi.fn()} />],
  ['ExecutiveSummaryButton', () => <ExecutiveSummaryButton {...props} />],
] as const;

describe('E422 — dado simulado do BI sempre avisado', () => {
  beforeEach(() => {
    s.mock = true;
  });

  it.each(telas)('%s avisa quando o dado é simulado', (_nome, tela) => {
    render(<MemoryRouter>{tela()}</MemoryRouter>);
    expect(aviso()).toBeInTheDocument();
  });

  it.each(telas)('%s não avisa quando o dado é real', (_nome, tela) => {
    s.mock = false;
    render(<MemoryRouter>{tela()}</MemoryRouter>);
    expect(aviso()).not.toBeInTheDocument();
  });

  it('o resumo copiado leva o aviso junto', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<ExecutiveSummaryButton {...props} />);
    await user.click(screen.getByRole('button', { name: /resumo/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /copiar/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0]?.[0]).toContain('DADOS SIMULADOS');
  });

  it('alerta de churn não usa categoria de exemplo', () => {
    render(
      <MemoryRouter>
        <ChurnRiskBanner clientId="c1" clientName="Cliente Teste" />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/Garrafas/)).not.toBeInTheDocument();
  });
});
