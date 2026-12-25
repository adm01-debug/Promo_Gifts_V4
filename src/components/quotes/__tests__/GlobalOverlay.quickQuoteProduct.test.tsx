import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';

// O overlay é global e é quem monta o FAB. Antes da correção ele montava
// `<QuickQuoteFAB />` sem props, então `productId` (QuickQuoteFAB.tsx:110) nunca
// era preenchido e o botão abria /orcamentos/novo sem o produto da PDP.
vi.mock('@/components/onboarding/OnboardingTour', () => ({ OnboardingTour: () => null }));
vi.mock('@/components/common/EnhancedSpotlight', () => ({ EnhancedSpotlight: () => null }));
vi.mock('@/components/common/ScrollToTopButton', () => ({ ScrollToTopButton: () => null }));
vi.mock('@/components/common/ScrollProgress', () => ({
  ScrollProgressIndicator: () => null,
}));
vi.mock('@/components/compare/FloatingCompareBar', () => ({ FloatingCompareBar: () => null }));
vi.mock('@/components/mobile/SmartMobileNav', () => ({ SmartMobileNav: () => null }));

import { QuickQuoteFAB } from '../QuickQuoteFAB';
import { GlobalOverlay } from '@/components/layout/GlobalOverlay';

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="pathname">{`${location.pathname}${location.search}`}</span>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      {children}
      <LocationProbe />
    </TooltipProvider>
  );
}

function renderWithPath(initialPath: string, node: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Shell>
        <Routes>
          <Route path="/produto/:id" element={null} />
          <Route path="*" element={null} />
        </Routes>
        {node}
      </Shell>
    </MemoryRouter>,
  );
}

async function openNewQuoteAction(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId('quick-quote-fab'));
  await user.click(await screen.findByRole('button', { name: 'Novo Orçamento' }));
}

describe('GlobalOverlay -> QuickQuoteFAB', () => {
  it('passa o produto aberto na PDP para o FAB (o overlay lê /produto/:id)', async () => {
    const user = userEvent.setup();
    renderWithPath('/produto/abc-123', <GlobalOverlay />);

    await openNewQuoteAction(user);

    expect(screen.getByTestId('pathname').textContent).toBe('/orcamentos/novo?productId=abc-123');
  });

  it('fora da PDP o FAB continua abrindo o orçamento vazio', async () => {
    const user = userEvent.setup();
    renderWithPath('/catalogo', <GlobalOverlay />);

    await openNewQuoteAction(user);

    expect(screen.getByTestId('pathname').textContent).toBe('/orcamentos/novo');
  });
});

describe('QuickQuoteFAB', () => {
  it('anexa productId quando recebe a prop', async () => {
    const user = userEvent.setup();
    renderWithPath('/qualquer', <QuickQuoteFAB productId="p-42" />);

    await openNewQuoteAction(user);

    expect(screen.getByTestId('pathname').textContent).toBe('/orcamentos/novo?productId=p-42');
  });
});
