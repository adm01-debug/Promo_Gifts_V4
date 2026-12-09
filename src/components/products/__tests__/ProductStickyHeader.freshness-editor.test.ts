/**
 * `PriceFreshnessThresholdEditor` existia sem consumidor: o admin não tinha
 * como definir a janela de validade de preço de um produto pela interface,
 * embora o override já fosse lido pelo badge de frescor.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(p, 'utf8');

describe('editor de validade do preço no cabeçalho do produto', () => {
  it('o cabeçalho monta o editor ao lado do badge de frescor', () => {
    const header = ler('src/components/products/ProductStickyHeader.tsx');
    expect(header).toContain("from './PriceFreshnessThresholdEditor'");
    expect(header).toContain('<PriceFreshnessThresholdEditor');
    expect(header).toContain('productId={productId}');
  });

  it('o editor recebe o limiar efetivo, que cai no padrão de 60 dias', () => {
    const header = ler('src/components/products/ProductStickyHeader.tsx');
    expect(header).toContain('currentEffectiveDays={product?.priceFreshnessThresholdDays ?? 60}');
  });

  it('o editor continua escondido para quem não é admin', () => {
    const editor = ler('src/components/products/PriceFreshnessThresholdEditor.tsx');
    expect(editor).toContain('if (!isAdmin) return null;');
  });
});
