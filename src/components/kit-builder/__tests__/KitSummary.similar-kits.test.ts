/**
 * Contrato de montagem: o resumo do kit exibe o widget de "Kits semelhantes"
 * (inspiração por sobreposição de SKU). Sem guarda, o componente volta a ficar
 * órfão sem que ninguém perceba.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('KitSummary monta SimilarKitsWidget', () => {
  const src = ler('src/components/kit-builder/KitSummary.tsx');

  it('importa o widget', () => {
    expect(src).toContain("import { SimilarKitsWidget } from '@/components/kit-builder/SimilarKitsWidget'");
  });

  it('renderiza com os SKUs dos itens do kit', () => {
    expect(src).toContain('<SimilarKitsWidget currentSkus={items.map((i) => i.sku)} />');
  });
});

describe('SimilarKitsWidget calcula sobreposição real', () => {
  const src = ler('src/components/kit-builder/SimilarKitsWidget.tsx');

  it('não renderiza quando o kit está vazio', () => {
    expect(src).toContain('if (currentSkus.length === 0) return null;');
  });
});
