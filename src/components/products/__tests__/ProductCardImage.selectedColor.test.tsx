import { render } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { describe, expect, it } from 'vitest';
import { ProductCardImage } from '../ProductCardImage';
import type { Product } from '@/types/product-catalog';

// Reproduz o defeito de 16/12/2026: clicar na bolinha da cor trocava o estoque e nao a foto, porque o item 0 do
// mini-carrossel (miniatura carregada no hover) vencia a imagem da cor escolhida.
const produto: Product = {
  id: 'p-necessaire',
  name: 'Nécessaire nylon',
  description: '',
  shortDescription: '',
  price: 12.06,
  image_url: 'https://cdn/vermelho.jpg',
  images: ['https://cdn/vermelho.jpg'],
  set_image_url: 'https://cdn/todas-as-cores.jpg',
  sku: 'P@15253',
  stock: 843,
  colors: [],
  materials: [],
  minQuantity: 1,
  stockStatus: 'in-stock',
  featured: false,
  newArrival: false,
  onSale: false,
  isKit: false,
  category: { id: 'c', name: 'Necessaire' },
  supplier: { id: 's', name: 'XBZ Brindes' },
  tags: { publicoAlvo: [], datasComemorativas: [], endomarketing: [], ramo: [], nicho: [] },
} as Product;

const carrossel = [
  { name: 'VERMELHO', hex: '#f00', image: 'https://cdn/vermelho.jpg' },
  { name: 'AZUL', hex: '#00f', image: 'https://cdn/azul-miniatura.jpg' },
];

function renderCard(props: {
  selectedColorImage?: string | null;
  cardImageUrl?: string;
  isHovered?: boolean;
}) {
  return render(
    <BrowserRouter>
      <TooltipProvider>
        <ProductCardImage
          product={produto}
          cardImageUrl={props.cardImageUrl ?? 'https://cdn/vermelho.jpg'}
          imageLoaded
          isHovered={props.isHovered ?? false}
          computedImageScale={1}
          allMatchingVariants={carrossel}
          hasMultipleVariants
          safeVariantIdx={0}
          selectedColorImage={props.selectedColorImage}
          priority
        />
      </TooltipProvider>
    </BrowserRouter>,
  );
}

const fotos = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('img')).map((i) => i.getAttribute('src') ?? '');

describe('ProductCardImage — bolinha da cor troca a foto', () => {
  it('sem cor escolhida, segue o mini-carrossel como antes', () => {
    const { container } = renderCard({});
    expect(fotos(container).some((s) => s.includes('vermelho'))).toBe(true);
  });

  it('com a cor AZUL escolhida, mostra a foto azul e nao a primeira cor', () => {
    const { container } = renderCard({
      selectedColorImage: 'https://cdn/azul.jpg',
      cardImageUrl: 'https://cdn/azul.jpg',
    });
    const s = fotos(container);
    expect(s.some((x) => x.includes('azul.jpg'))).toBe(true);
    expect(s.some((x) => x.includes('vermelho'))).toBe(false);
  });

  it('com cor escolhida, o hover nao troca para a foto de todas as cores', () => {
    const { container } = renderCard({
      selectedColorImage: 'https://cdn/azul.jpg',
      cardImageUrl: 'https://cdn/azul.jpg',
      isHovered: true,
    });
    expect(fotos(container).some((x) => x.includes('todas-as-cores'))).toBe(false);
  });
});
