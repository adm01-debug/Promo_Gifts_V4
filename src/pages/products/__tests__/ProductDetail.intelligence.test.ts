/**
 * Contrato de montagem: a PDP exibe o ProductIntelligence (views, conversão e
 * "comprados juntos"). Sem guarda o componente volta a ficar órfão.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('ProductDetail monta ProductIntelligence', () => {
  const src = ler('src/pages/products/ProductDetail.tsx');

  it('importa o componente', () => {
    expect(src).toContain("import { ProductIntelligence } from '@/components/products/ProductIntelligence'");
  });

  it('renderiza com id e SKU do produto carregado', () => {
    expect(src).toContain('<ProductIntelligence productId={product.id} productSku={product.sku} />');
  });
});

describe('ProductIntelligence tolera produto sem dados', () => {
  const src = ler('src/components/products/ProductIntelligence.tsx');

  it('só exibe métricas quando há views ou pedidos', () => {
    expect(src).toContain('const hasData = insights && (insights.totalViews > 0 || insights.totalOrders > 0);');
  });
});
