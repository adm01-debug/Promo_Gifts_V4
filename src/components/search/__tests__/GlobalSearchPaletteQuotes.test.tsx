import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import { GlobalSearchPalette } from '../GlobalSearchPalette';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeContext } from '@/contexts/ThemeContext';

const quote = { id: 'q-uuid', title: '10025/26', href: '/orcamentos/q-uuid', type: 'quote' };

vi.mock('../useGlobalSearch', () => ({
  useGlobalSearch: () => ({
    open: true,
    setOpen: vi.fn(),
    handleOpenVoiceOverlay: vi.fn(),
    voiceOverlayOpen: false,
    results: [quote],
    query: 'acme',
    setQuery: vi.fn(),
    handleSelect: vi.fn(),
    groupedResults: { quote: [quote] },
  }),
}));

const theme = {
  theme: 'dark' as const,
  setTheme: vi.fn(),
  tooltipStyle: 'compact' as const,
  setTooltipStyle: vi.fn(),
};

describe('GlobalSearchPalette — orçamentos', () => {
  it('mostra o orçamento vindo do servidor quando se busca pelo nome do cliente', () => {
    render(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      <ThemeContext.Provider value={theme as any}>
        <BrowserRouter>
          <TooltipProvider>
            <GlobalSearchPalette />
          </TooltipProvider>
        </BrowserRouter>
      </ThemeContext.Provider>,
    );

    expect(screen.getByText('10025/26')).toBeTruthy();
  });
});
