import type { Product } from '@/types/product-catalog';

/** JSON-LD schema.org/Product da página de detalhe (SEO). */
export function buildProductJsonLd(product: Product) {
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  const hasPrice = typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0;

  // Ensure images are absolute URLs
  const absoluteImages = (product.images || [])
    .filter(Boolean)
    .map((img) =>
      img.startsWith('http') ? img : `${origin}${img.startsWith('/') ? '' : '/'}${img}`,
    );

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || `${product.name} - Brinde Promocional`,
    sku: product.sku,
    mpn: product.sku,
    image: absoluteImages,
    url: currentUrl,
    brand: {
      '@type': 'Brand',
      name: product.supplier?.name || product.brand || 'Promo Gifts',
    },
    // Preço ausente (sale_price nulo) não vira oferta de R$ 0,00 no Google.
    ...(hasPrice
      ? {
          offers: {
            '@type': 'Offer',
            price: product.price,
            priceCurrency: 'BRL',
            priceValidUntil: nextYear.toISOString().split('T')[0],
            itemCondition: 'https://schema.org/NewCondition',
            availability:
              product.stockStatus === 'in-stock'
                ? 'https://schema.org/InStock'
                : product.stockStatus === 'out-of-stock'
                  ? 'https://schema.org/OutOfStock'
                  : 'https://schema.org/LimitedAvailability',
            seller: { '@type': 'Organization', name: 'Promo Gifts' },
            url: currentUrl,
          },
        }
      : {}),
    category: product.category?.name,
    material: product.materials?.join(', '),
  };
}
