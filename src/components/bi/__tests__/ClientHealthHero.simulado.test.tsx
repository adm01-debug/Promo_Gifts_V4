import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const isMockState = { affinity: true, clientCats: true };

vi.mock('@/hooks/bi/useClientHealthScore', () => ({
  useClientHealthScore: () => ({
    isLoading: false,
    score: 55,
    tier: 'healthy',
    breakdown: {
      recency: { score: 50, weight: 30, label: 'Recência' },
      frequency: { score: 50, weight: 25, label: 'Frequência' },
      ticket: { score: 50, weight: 20, label: 'Ticket vs setor' },
      growth: { score: 50, weight: 15, label: 'Crescimento' },
      shareOfWallet: { score: 50, weight: 10, label: 'Share-of-wallet' },
    },
    shareOfWalletPct: 40,
    potentialUntappedBRL: 1000,
    growthPct: 3,
    nextActionLabel: 'Ligar',
    nextActionDetail: 'Retomar contato',
    scriptHint: '',
    windowLabel: '90 dias',
    crossZoneInsight: null,
    ctaLabel: 'Abrir orçamento',
    ctaUrgent: false,
  }),
}));

vi.mock('@/hooks/bi/useClientAffinity', () => ({
  useClientAffinity: () => ({
    data: { isMock: isMockState.affinity, realProductsCount: 0, categories: [], topProducts: [] },
  }),
}));

vi.mock('@/hooks/bi/useClientCategoryAffinity', () => ({
  useClientCategoryAffinity: () => ({
    isMock: isMockState.clientCats,
    realProductsCount: 0,
    categories: [],
    favorite: null,
  }),
}));

vi.mock('@/hooks/bi/useIndustryTrends', () => ({
  useIndustryTrends: () => ({ data: { isMock: true, companiesInRamo: 0, trends: [] } }),
}));

vi.mock('@/hooks/bi/useIndustryCategoryTrends', () => ({
  useIndustryCategoryTrends: () => ({ isMock: true, companiesInRamo: 0, categories: [] }),
}));

import { ClientHealthHero } from '@/components/bi/ClientHealthHero';

const SELO = 'Dados simulados (cliente sem histórico)';

describe('ClientHealthHero — aviso de dados simulados', () => {
  beforeEach(() => {
    isMockState.affinity = true;
    isMockState.clientCats = true;
  });

  it('mostra o selo quando afinidade e categorias vêm do mock', () => {
    render(
      <MemoryRouter>
        <ClientHealthHero clientId="cli-1" ramoAtividade="Brindes" clientName="ACME" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('bi-dados-simulados')).toHaveTextContent(SELO);
  });

  it('mostra o selo quando só uma das duas fontes vem do mock', () => {
    isMockState.affinity = false;
    render(
      <MemoryRouter>
        <ClientHealthHero clientId="cli-1" ramoAtividade="Brindes" clientName="ACME" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('bi-dados-simulados')).toBeTruthy();
  });

  it('não mostra o selo quando as duas fontes têm dados reais', () => {
    isMockState.affinity = false;
    isMockState.clientCats = false;
    render(
      <MemoryRouter>
        <ClientHealthHero clientId="cli-1" ramoAtividade="Brindes" clientName="ACME" />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('bi-dados-simulados')).toBeNull();
  });
});
