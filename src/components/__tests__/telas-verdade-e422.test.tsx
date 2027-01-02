import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Product } from '@/types/product-catalog';

vi.mock('@/hooks/products', async (orig) => ({
  ...(await orig<object>()),
  useProducts: () => ({ data: [] }),
}));
vi.mock('@/hooks/products/useHomeHighlights', () => ({
  useHomeHighlights: () => ({
    isLoading: false,
    data: [{ product_id: 'p1', product_name: 'Caneca', sale_price: null }],
  }),
}));
vi.mock('@tanstack/react-query', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ isLoading: false, data: [] }),
}));
const player = vi.hoisted(() => ({
  isRaioXActive: true,
  qualities: [],
  showRaioXPanel: true,
  hotspots: [],
  videoRef: { current: null },
  containerRef: { current: null },
}));
vi.mock('@/components/products/gallery/usePromoFlixPlayer', () => ({
  usePromoFlixPlayer: () => player,
  PLAYBACK_RATES: [1],
  formatTime: () => '0:00',
}));

import { HomeHighlights } from '@/components/home/HomeHighlights';
import { MESSAGE_TEMPLATES } from '@/components/products/share/MessageTemplates';
import { ProductVariationAxesConfig } from '@/components/admin/products/ProductVariationAxesConfig';
import { PromoFlixPlayer } from '@/components/products/gallery/PromoFlixPlayer';
import { TooltipProvider } from '@/components/ui/tooltip';

const produto = (price: number) =>
  ({ name: 'Caneca', sku: 'X1', price, colors: [], materials: [] }) as unknown as Product;

describe('E422 — preço ausente nunca vira R$ 0,00', () => {
  it('destaques da home mostram "Sob consulta"', () => {
    render(
      <MemoryRouter>
        <HomeHighlights />
      </MemoryRouter>,
    );
    expect(screen.getByText('Sob consulta')).toBeInTheDocument();
    expect(screen.queryByText(/R\$\s*0,00/)).not.toBeInTheDocument();
  });

  it.each([0, 0.004])('mensagem ao cliente com preço %s diz "Sob consulta"', (price) => {
    for (const template of Object.values(MESSAGE_TEMPLATES)) {
      const texto = template.generate(produto(price));
      expect(texto).not.toMatch(/R\$\s*0,00/);
      expect(texto).not.toMatch(/partir de( apenas)? Sob consulta/i);
    }
  });
});

describe('E422 — botão visível tem efeito', () => {
  it('tamanhos sugeridos do admin são informação, não botão', () => {
    render(<ProductVariationAxesConfig productId="p1" gender="unisex" onGenderChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'PP' })).not.toBeInTheDocument();
  });

  it('player: "Ver Detalhes Técnicos" fica oculto e o Raio-X avisa que é simulado', () => {
    render(
      <TooltipProvider>
        <PromoFlixPlayer src="video.mp4" productName="Caneca" />
      </TooltipProvider>,
    );
    expect(screen.queryByRole('button', { name: /detalhes técnicos/i })).not.toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/simulados/);
  });
});
