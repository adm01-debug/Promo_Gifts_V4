import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { describe, expect, it } from 'vitest';
import { ProductCardImage } from '../ProductCardImage';
import type { Product } from '@/types/product-catalog';

const baseProduct: Product = {
  id: 'prod-video',
  name: 'Garrafa — ref. GV01',
  description: '',
  shortDescription: '',
  price: 47.09,
  image_url: '/placeholder.svg',
  images: ['/placeholder.svg'],
  sku: 'GV01',
  stock: 0,
  colors: [],
  materials: [],
  minQuantity: 1,
  stockStatus: 'out-of-stock',
  featured: false,
  newArrival: false,
  onSale: false,
  isKit: false,
  category: { id: 'cat-kit', name: 'Garrafas' },
  supplier: { id: 'supplier', name: 'Asia Import' },
  tags: { publicoAlvo: [], datasComemorativas: [], endomarketing: [], ramo: [], nicho: [] },
};

function renderImage(product: Product, categoryName?: string | null) {
  return render(
    <BrowserRouter>
      <TooltipProvider>
        <ProductCardImage
          product={product}
          cardImageUrl="/placeholder.svg"
          imageLoaded
          isHovered={false}
          computedImageScale={1}
          allMatchingVariants={[]}
          hasMultipleVariants={false}
          safeVariantIdx={0}
          categoryName={categoryName}
          priority
        />
      </TooltipProvider>
    </BrowserRouter>,
  );
}

describe('ProductCardImage — selo Vídeo (Medallion 4.3)', () => {
  it('mostra o selo quando hasVideo=true', () => {
    renderImage({ ...baseProduct, hasVideo: true });
    expect(screen.getByTestId('card-video-badge')).toHaveTextContent('Vídeo');
  });

  it('não mostra o selo sem vídeo', () => {
    renderImage({ ...baseProduct, hasVideo: false });
    expect(screen.queryByTestId('card-video-badge')).toBeNull();
  });
});
