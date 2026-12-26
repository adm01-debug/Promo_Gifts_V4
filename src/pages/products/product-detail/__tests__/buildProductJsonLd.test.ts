import { describe, it, expect } from 'vitest';
import { buildProductJsonLd } from '../buildProductJsonLd';
import type { Product } from '@/types/product-catalog';

const baseProduct = {
  id: 'p1',
  name: 'Sacola em juta 280g/m²',
  sku: '09575NOVO',
  description: null,
  price: 0,
  images: [],
  colors: [],
  materials: [],
  stockStatus: 'in-stock',
  category: { id: 1, name: 'Sacolas' },
} as unknown as Product;

describe('buildProductJsonLd', () => {
  it('não inventa oferta de R$ 0,00 quando o preço está ausente', () => {
    const ld = buildProductJsonLd(baseProduct);
    expect(ld.offers).toBeUndefined();
    expect(JSON.stringify(ld)).not.toContain('"price":0');
  });

  it('inclui oferta com preço e moeda quando o preço é positivo', () => {
    const ld = buildProductJsonLd({ ...baseProduct, price: 19.9 } as Product);
    expect(ld.offers?.price).toBe(19.9);
    expect(ld.offers?.priceCurrency).toBe('BRL');
  });
});