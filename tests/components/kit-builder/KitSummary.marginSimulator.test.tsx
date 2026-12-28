import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KitState } from '@/lib/kit-builder';

// Só o simulador de margem importa aqui: o resto do resumo é substituído por stubs.
vi.mock('@/components/kit-builder/KitMarginSimulator', () => ({
  KitMarginSimulator: ({ totalPrice }: { totalPrice: number }) => (
    <div data-testid="margin-simulator">{totalPrice}</div>
  ),
}));
vi.mock('@/hooks/kit-builder', () => ({
  useKitStockValidation: () => ({
    alerts: [],
    stockByProduct: new Map(),
    hasStockIssues: false,
    stockStatus: 'available',
  }),
}));
vi.mock('@/hooks/kit-builder/useKitQuantityDiscount', () => ({
  useKitQuantityDiscount: () => ({ discountFor: () => null, isError: false }),
}));
vi.mock('@/hooks/freight', () => ({
  useKitFreightPlan: () => ({ plan: null, isLoading: false, error: null, products: [] }),
  // ProductionLeadTimeCard.tsx:96 lê useProductionLeadTime do mesmo índice;
  // sem a entrada aqui o mock derruba o render do KitSummary inteiro.
  useProductionLeadTime: () => ({
    leadTime: null,
    unlinkedItems: 0,
    isLoading: false,
    isError: false,
    refetch: async () => {},
  }),
}));
const { stub } = vi.hoisted(() => ({ stub: () => null }));
vi.mock('@/components/kit-builder/KitVisualPreview', () => ({ KitVisualPreview: stub }));
vi.mock('@/components/kit-builder/DiscontinuedItemsAlert', () => ({
  DiscontinuedItemsAlert: stub,
}));
vi.mock('@/components/freight-plan/FreightPlanPanel', () => ({ FreightPlanPanel: stub }));
vi.mock('@/components/kit-builder/kit-summary/KitIdentificationCard', () => ({
  KitIdentificationCard: stub,
}));
vi.mock('@/components/kit-builder/kit-summary/KitStatsCards', () => ({ KitStatsCards: stub }));
vi.mock('@/components/kit-builder/kit-summary/KitCompositionCard', () => ({
  KitCompositionCard: stub,
}));
vi.mock('@/components/kit-builder/kit-summary/KitPricingCard', () => ({ KitPricingCard: stub }));
vi.mock('@/components/kit-builder/kit-summary/KitActionsBar', () => ({ KitActionsBar: stub }));
vi.mock('@/components/kit-builder/kit-summary/KitValidationChecklist', () => ({
  KitValidationChecklist: stub,
}));
vi.mock('@/components/kit-builder/KitConflictAlerts', () => ({ KitConflictAlerts: stub }));
vi.mock('@/components/kit-builder/KitPresentablePreview', () => ({
  KitPresentablePreview: stub,
}));
vi.mock('@/components/kit-builder/KitPersonalizationPreview', () => ({
  KitPersonalizationPreview: stub,
}));
vi.mock('@/components/kit-builder/KitStockForecastCard', () => ({ KitStockForecastCard: stub }));
vi.mock('@/components/kit-builder/SimilarKitsWidget', () => ({ SimilarKitsWidget: stub }));
vi.mock('@/components/kit-builder/KitPriceHistoryCard', () => ({ KitPriceHistoryCard: stub }));
vi.mock('@/components/quotes/ClientPicker', () => ({ ClientPicker: stub }));

import { KitSummary } from '@/components/kit-builder/KitSummary';

const kitState: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: {
    id: 'box',
    name: 'Caixa',
    sku: 'BOX',
    imageUrl: null,
    price: 10,
    priceKnown: true,
    internalWidth: 20,
    internalHeight: 20,
    internalDepth: 20,
    internalVolume: 8000,
  },
  items: [
    {
      id: 'item',
      name: 'Caneca',
      sku: 'SKU',
      imageUrl: null,
      price: 5,
      priceKnown: true,
      quantity: 1,
      width: 1,
      height: 1,
      depth: 1,
      volume: 1,
      stock: 50,
    },
  ],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 1,
  availableVolume: 7999,
  volumeUsagePercent: 1,
  totalWeight: 0,
  boxPrice: 10,
  itemsPrice: 5,
  personalizationPrice: 0,
  totalPrice: 30,
  isValid: true,
  validationErrors: [],
};

function renderSummary(personalization: KitState['personalization']) {
  return render(
    <KitSummary
      kitState={{ ...kitState, personalization }}
      kitQuantity={2}
      kitName="Kit"
      onKitNameChange={vi.fn()}
      onKitQuantityChange={vi.fn()}
    />,
  );
}

afterEach(cleanup);

describe('KitSummary - simulador de margem (P0 #51)', () => {
  it('não simula margem com personalização habilitada sem preço', () => {
    renderSummary({ box: { enabled: true, techniqueName: 'Laser' }, items: {} });
    expect(screen.queryByTestId('margin-simulator')).not.toBeInTheDocument();
  });

  it('simula margem sobre o total com a personalização precificada', () => {
    renderSummary({ box: { enabled: true, techniqueName: 'Laser', estimatedPrice: 2 }, items: {} });
    // (10 + 5 + 2) x 2 kits = 34
    expect(screen.getByTestId('margin-simulator')).toHaveTextContent('34');
  });
});
