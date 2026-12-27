import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KitItem, KitState } from '@/lib/kit-builder';

const { autoTableMock, doc } = vi.hoisted(() => {
  const stub = {
    lastAutoTable: { finalY: 100 },
    internal: { pageSize: { getHeight: () => 297 } },
    addPage: vi.fn(),
    getNumberOfPages: vi.fn(() => 1),
    setPage: vi.fn(),
    setFillColor: vi.fn(),
    setTextColor: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    setFontSize: vi.fn(),
    setFont: vi.fn(),
    getTextWidth: vi.fn(() => 20),
    rect: vi.fn(),
    roundedRect: vi.fn(),
    line: vi.fn(),
    splitTextToSize: vi.fn((text: string) => [text]),
    text: vi.fn(),
    output: vi.fn(() => new Blob(['pdf'])),
  };
  return { autoTableMock: vi.fn(), doc: stub };
});

vi.mock('jspdf', () => ({
  default: function jsPdfStub() {
    return doc;
  },
}));
vi.mock('jspdf-autotable', () => ({ default: autoTableMock }));

const { generateKitPDF } = await import('@/utils/kitPdfGenerator');

const item: KitItem = {
  id: 'p1',
  name: 'Camiseta',
  sku: 'CAM',
  imageUrl: null,
  price: 25,
  width: 1,
  height: 1,
  depth: 1,
  volume: 1,
  quantity: 1,
  selectedColor: { name: 'Azul' },
  selectedSize: 'GG',
};
const state: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: null,
  items: [item],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 1,
  availableVolume: 0,
  volumeUsagePercent: 0,
  totalWeight: 0,
  boxPrice: 0,
  itemsPrice: 25,
  personalizationPrice: 0,
  totalPrice: 25,
  isValid: true,
  validationErrors: [],
};

describe('PDF do kit', () => {
  beforeEach(() => {
    autoTableMock.mockReset();
    doc.addPage.mockClear();
    doc.roundedRect.mockClear();
  });

  it('abre página nova quando a caixa de totais não cabe depois da tabela', () => {
    autoTableMock.mockImplementation(() => {
      doc.lastAutoTable = { finalY: 265 };
    });
    generateKitPDF({ kitState: state, kitQuantity: 10 });
    const totalBox = doc.roundedRect.mock.calls.find((call) => call[0] === 110);
    expect(totalBox?.[1]).toBeLessThan(100);
    expect(doc.addPage).toHaveBeenCalled();
  });

  it('mostra a cor e o tamanho escolhidos na composição', () => {
    autoTableMock.mockImplementation(() => {
      doc.lastAutoTable = { finalY: 100 };
    });
    generateKitPDF({ kitState: state, kitQuantity: 1 });
    expect(autoTableMock.mock.calls[0]?.[1].body[0][0]).toBe('Camiseta — Azul, GG');
  });
});
