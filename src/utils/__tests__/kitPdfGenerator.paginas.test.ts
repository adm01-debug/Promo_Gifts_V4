/**
 * PDF do kit com jsPDF de verdade: várias páginas, numeração e nada impresso fora da folha.
 */
import { describe, expect, it, vi } from 'vitest';
import type { KitItem, KitState } from '@/lib/kit-builder';

interface Escrita {
  pagina: number;
  y: number;
  texto: string;
}

const registro = vi.hoisted(() => ({ escritas: [] as Escrita[], paginas: 0 }));

vi.mock('jspdf', async (importOriginal) => {
  const real = await importOriginal<typeof import('jspdf')>();
  function JsPdfObservado(options: ConstructorParameters<typeof real.default>[0]) {
    const doc = new real.default(options);
    const original = doc.text.bind(doc);
    doc.text = ((...args: Parameters<typeof original>) => {
      registro.escritas.push({
        pagina: doc.getCurrentPageInfo().pageNumber,
        y: Number(args[2]),
        texto: String(args[0]),
      });
      return original(...args);
    }) as typeof doc.text;
    const output = doc.output.bind(doc);
    doc.output = ((...args: Parameters<typeof output>) => {
      registro.paginas = doc.getNumberOfPages();
      return output(...args);
    }) as typeof doc.output;
    return doc;
  }
  return { ...real, default: JsPdfObservado };
});

const { generateKitPDF } = await import('@/utils/kitPdfGenerator');

const ALTURA_A4_MM = 297;

function kit(quantidadeDeItens: number): KitState {
  const items: KitItem[] = Array.from({ length: quantidadeDeItens }, (_, i) => ({
    id: `p${i}`,
    name: `Item ${i + 1}`,
    sku: `SKU-${i + 1}`,
    imageUrl: null,
    price: 7.99,
    width: 5,
    height: 5,
    depth: 5,
    volume: 125,
    quantity: 1,
  }));
  return {
    name: 'Kit grande',
    kitType: 'montado',
    box: null,
    items,
    personalization: { box: { enabled: false }, items: {} },
    totalItemsVolume: 0,
    availableVolume: 0,
    volumeUsagePercent: 0,
    totalWeight: 0,
    boxPrice: 0,
    itemsPrice: 0,
    personalizationPrice: 0,
    totalPrice: 0,
    isValid: true,
    validationErrors: [],
  };
}

function gerar(quantidadeDeItens: number) {
  registro.escritas = [];
  generateKitPDF({ kitState: kit(quantidadeDeItens), kitQuantity: 7 });
  return { paginas: registro.paginas, escritas: registro.escritas };
}

describe('PDF do kit em várias páginas', () => {
  it('numera todas as páginas e mantém todos os itens', () => {
    const { paginas, escritas } = gerar(80);
    expect(paginas).toBeGreaterThan(2);
    for (let pagina = 1; pagina <= paginas; pagina++) {
      const daPagina = escritas.filter((e) => e.pagina === pagina).map((e) => e.texto);
      expect(daPagina).toContain(`Página ${pagina} de ${paginas}`);
    }
    const textos = new Set(escritas.map((e) => e.texto));
    for (const n of [1, 40, 80]) expect(textos).toContain(`Item ${n}`);
  });

  it('não escreve nada abaixo da folha, para qualquer quantidade de itens', () => {
    const fora: string[] = [];
    for (let n = 1; n <= 60; n++) {
      for (const e of gerar(n).escritas) {
        if (e.y > ALTURA_A4_MM) fora.push(`${n} itens: "${e.texto}" em y=${Math.round(e.y)}`);
      }
    }
    expect(fora).toEqual([]);
  });
});
