/**
 * Paridade tela x PDF (kit-maker, item da linha 49): o total que o resumo
 * comercial mostra e o total impresso no PDF saem do mesmo
 * `calculateTotalKitPrice`; para a mesma composicao os dois numeros tem de
 * coincidir. Sem isso, uma mudanca no card pode divergir do PDF entregue ao
 * cliente sem nenhum teste vermelho.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { KitBox, KitItem, KitState } from '@/lib/kit-builder';

const { autoTableMock, jsPdfCtorMock, docStub, textCalls } = vi.hoisted(() => {
  const calls: unknown[][] = [];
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
    text: vi.fn((value: unknown) => {
      calls.push([value]);
    }),
    output: vi.fn(() => new Blob(['pdf'], { type: 'application/pdf' })),
  };
  function jsPdfStub() {
    return stub;
  }
  return {
    autoTableMock: vi.fn(),
    jsPdfCtorMock: vi.fn(jsPdfStub),
    docStub: stub,
    textCalls: calls,
  };
});

vi.mock('jspdf', () => ({ default: jsPdfCtorMock }));
vi.mock('jspdf-autotable', () => ({ default: autoTableMock }));

const { generateKitPDF } = await import('@/utils/kitPdfGenerator');
const { KitPricingCard } = await import('../KitPricingCard');
const { calculateTotalKitPrice, formatCurrency } = await import('@/lib/kit-builder');

function makeItem(overrides: Partial<KitItem> = {}): KitItem {
  return {
    id: 'prod-1',
    name: 'Caneca',
    sku: 'SKU-1',
    imageUrl: null,
    price: 25,
    width: 10,
    height: 10,
    depth: 10,
    volume: 1000,
    quantity: 2,
    ...overrides,
  };
}

function makeBox(overrides: Partial<KitBox> = {}): KitBox {
  return {
    id: 'box-1',
    name: 'Caixa Kraft',
    sku: 'BOX-1',
    imageUrl: null,
    price: 10,
    internalWidth: 30,
    internalHeight: 20,
    internalDepth: 15,
    internalVolume: 9000,
    ...overrides,
  };
}

function makeState(overrides: Partial<KitState> = {}): KitState {
  return {
    name: 'Kit Teste',
    kitType: 'montado',
    box: makeBox(),
    items: [makeItem()],
    personalization: { box: { enabled: false }, items: {} },
    totalItemsVolume: 2000,
    availableVolume: 9000,
    volumeUsagePercent: 22,
    totalWeight: 400,
    boxPrice: 10,
    itemsPrice: 50,
    personalizationPrice: 0,
    totalPrice: 60,
    isValid: true,
    validationErrors: [],
    ...overrides,
  };
}

beforeEach(() => {
  autoTableMock.mockClear();
  docStub.text.mockClear();
  textCalls.length = 0;
});

describe('paridade entre o resumo comercial e o PDF', () => {
  it('imprime no PDF o mesmo total que a tela mostra para a mesma composicao', () => {
    const kitState = makeState();
    const kitQuantity = 10;
    const expected = formatCurrency(
      calculateTotalKitPrice(kitState.box, kitState.items, kitState.personalization, kitQuantity)
        .total,
    );

    render(
      <KitPricingCard
        kitState={kitState}
        kitQuantity={kitQuantity}
        onKitQuantityChange={() => {}}
      />,
    );
    const onScreen = screen.getByTestId('kit-summary-total').textContent?.trim();

    expect(onScreen).toBe(expected);

    generateKitPDF({ kitState, kitQuantity });
    const printed = textCalls.flat().map((value) => String(value));
    expect(printed).toContain(onScreen);
  });
});