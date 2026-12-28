/** Cliente real sem histórico não recebe nota de saúde nem sugestões inventadas. */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ health: vi.fn() }));
vi.mock('@/hooks/bi/useClientHealthScore', () => ({ useClientHealthScore: h.health }));
vi.mock('@/hooks/bi/useClientAffinity', () => ({ useClientAffinity: () => ({ data: undefined }) }));
vi.mock('@/hooks/bi/useIndustryTrends', () => ({ useIndustryTrends: () => ({ data: undefined }) }));
vi.mock('@/hooks/bi/useClientCategoryAffinity', () => ({
  useClientCategoryAffinity: () => ({ categories: [], favorite: null }),
}));
vi.mock('@/hooks/bi/useIndustryCategoryTrends', () => ({
  useIndustryCategoryTrends: () => ({ categories: [] }),
}));
vi.mock('../ConfirmQuoteSuggestionsModal', () => ({ ConfirmQuoteSuggestionsModal: () => null }));

import { DEMO_CLIENT_ID } from '@/lib/bi/demoClient';
import { ClientHealthHero } from '../ClientHealthHero';

const saude = (isMock: boolean) => ({
  isLoading: false,
  isMock,
  score: 87,
  tier: 'healthy',
  breakdown: {},
  shareOfWalletPct: 10,
  potentialUntappedBRL: 0,
  growthPct: 0,
  nextActionLabel: 'Upsell premium',
  nextActionDetail: '',
  scriptHint: '',
  windowLabel: '',
  crossZoneInsight: '',
  ctaLabel: 'Criar orçamento',
  ctaUrgent: false,
});

const abrir = (clientId: string) =>
  render(<ClientHealthHero clientId={clientId} ramoAtividade="Tecnologia" clientName="ACME" />);

describe('ClientHealthHero sem histórico', () => {
  beforeEach(() => {
    h.health.mockReset();
  });

  it('não mostra nota simulada para cliente real', () => {
    h.health.mockReturnValue(saude(true));
    abrir('cliente-real');
    expect(screen.getByTestId('client-health-sem-historico')).toBeInTheDocument();
    expect(screen.queryByText('87')).not.toBeInTheDocument();
    expect(screen.queryByText('Upsell premium')).not.toBeInTheDocument();
  });

  it('mostra a nota quando ela vem de dado real', () => {
    h.health.mockReturnValue(saude(false));
    abrir('cliente-real');
    expect(screen.getByText('87')).toBeInTheDocument();
  });

  it('mantém o modo de demonstração', () => {
    h.health.mockReturnValue(saude(true));
    abrir(DEMO_CLIENT_ID);
    expect(screen.getByText('87')).toBeInTheDocument();
  });
});
