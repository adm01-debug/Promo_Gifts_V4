/**
 * kitPdfGenerator — cobertura dos drifts corrigidos no resgate do gerador:
 *  (a) personalização chaveada por `lineId` (mesmo produto em duas variantes);
 *  (b) `priceKnown: false` nunca imprime R$ 0,00 como preço real;
 *  (c) kit mínimo não lança.
 *
 * jspdf e jspdf-autotable são mockados: o teste verifica o CONTEÚDO entregue
 * ao autoTable, não o binário do PDF.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { KitBox, KitItem, KitState } from '@/lib/kit-builder';
import type { FreightPlan } from '@/lib/freight';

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
  // Declaração (não arrow): o gerador chama `new jsPDF(...)`.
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

const { generateKitPDF, resolverClientePdf } = await import('@/utils/kitPdfGenerator');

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
    quantity: 1,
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
    box: null,
    items: [],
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
    ...overrides,
  };
}

/** Linhas do corpo da primeira tabela desenhada (Composição do Kit). */
function compositionBody(): string[][] {
  const call = autoTableMock.mock.calls[0] as [unknown, { body: string[][] }];
  return call[1].body;
}

function allAutoTableBodies(): string[][] {
  return autoTableMock.mock.calls.flatMap(
    (call) => (call as [unknown, { body: string[][] }])[1].body,
  );
}

beforeEach(() => {
  autoTableMock.mockClear();
  jsPdfCtorMock.mockClear();
  docStub.text.mockClear();
  textCalls.length = 0;
});

describe('generateKitPDF', () => {
  it('usa a personalização da linha certa quando o mesmo produto aparece em duas variantes', () => {
    const azul = makeItem({
      id: 'prod-1',
      lineId: 'prod-1:var-azul',
      selectedVariantId: 'var-azul',
      name: 'Caneca Azul',
    });
    const vermelha = makeItem({
      id: 'prod-1',
      lineId: 'prod-1:var-vermelha',
      selectedVariantId: 'var-vermelha',
      name: 'Caneca Vermelha',
    });

    generateKitPDF({
      kitState: makeState({
        items: [azul, vermelha],
        personalization: {
          box: { enabled: false },
          items: {
            'prod-1:var-azul': { enabled: true, techniqueName: 'Serigrafia' },
            'prod-1:var-vermelha': { enabled: true, techniqueName: 'Laser' },
            // Chave legada pelo id do produto: só vale como fallback.
            'prod-1': { enabled: true, techniqueName: 'Bordado' },
          },
        },
      }),
      kitQuantity: 1,
    });

    const body = compositionBody();
    expect(body[0][0]).toBe('Caneca Azul');
    expect(body[0][5]).toBe('Serigrafia');
    expect(body[1][0]).toBe('Caneca Vermelha');
    expect(body[1][5]).toBe('Laser');
    expect(JSON.stringify(body)).not.toContain('Bordado');
  });

  it('cai para a chave legada pelo id do produto quando não há entrada por lineId', () => {
    generateKitPDF({
      kitState: makeState({
        items: [makeItem({ id: 'prod-9', name: 'Caderno' })],
        personalization: {
          box: { enabled: false },
          items: { 'prod-9': { enabled: true, techniqueName: 'Hot Stamping' } },
        },
      }),
      kitQuantity: 1,
    });

    expect(compositionBody()[0][5]).toBe('Hot Stamping');
  });

  it('não imprime R$ 0,00 para item com priceKnown false', () => {
    generateKitPDF({
      kitState: makeState({
        box: makeBox(),
        items: [makeItem({ price: 0, priceKnown: false, name: 'Caneca sem preço' })],
      }),
      kitQuantity: 1,
    });

    const body = compositionBody();
    const semPreco = body.find((row) => row[0] === 'Caneca sem preço');
    expect(semPreco?.[4]).toBe('Não informado');

    // Nenhuma tabela (composição ou detalhamento) pode exibir zero como preço.
    expect(JSON.stringify(allAutoTableBodies())).not.toContain('R$ 0,00');
    // E o detalhamento de preços não é renderizado como tabela de números.
    const printed = textCalls.flat().map((v) => JSON.stringify(v));
    expect(printed.some((t) => t.includes('Há preço não informado ou inválido'))).toBe(true);
  });

  it('não imprime total com personalização habilitada sem preço (P0 #51)', () => {
    generateKitPDF({
      kitState: makeState({
        items: [makeItem()],
        personalization: {
          box: { enabled: false },
          items: { 'prod-1:base': { enabled: true, techniqueName: 'Serigrafia' } },
        },
      }),
      kitQuantity: 10,
    });

    const printed = textCalls.flat().map((v) => JSON.stringify(v));
    expect(printed.some((t) => t.includes('Há personalização sem preço'))).toBe(true);
    // O total do lote (só produtos = R$ 250,00) não aparece como se fosse firme.
    expect(printed.some((t) => t.includes('250,00'))).toBe(false);
  });

  it('imprime o piso/setup da personalização no detalhamento de preços', () => {
    generateKitPDF({
      kitState: makeState({
        items: [makeItem()],
        personalization: {
          box: { enabled: false },
          items: {
            'prod-1:base': {
              enabled: true,
              techniqueName: 'Serigrafia',
              estimatedPrice: 2,
              setupCost: 80,
            },
          },
        },
      }),
      kitQuantity: 10,
    });

    const flat = JSON.stringify(allAutoTableBodies());
    expect(flat).toContain('Piso/setup considerado');
    expect(flat).toContain('80,00');
  });

  it('não lança com kit mínimo (sem caixa, sem itens) e devolve um Blob', () => {
    expect(() => generateKitPDF({ kitState: makeState(), kitQuantity: 1 })).not.toThrow();
    const blob = generateKitPDF({ kitState: makeState(), kitQuantity: 1 });
    expect(blob).toBeInstanceOf(Blob);
    expect(jsPdfCtorMock).toHaveBeenCalled();
  });

  it('imprime a seção de volumes para transporte quando o plano de frete está ok', () => {
    const plan = makeFreightPlan({ status: 'ok' });
    generateKitPDF({ kitState: makeState(), kitQuantity: 1, freightPlan: plan });

    const printed = textCalls.flat().map((v) => JSON.stringify(v));
    expect(printed.some((t) => t.includes('Volumes para transporte'))).toBe(true);
    // formatPlanForClient: só totais, conversa de cliente
    expect(printed.some((t) => t.includes('1 volume · 18,4 kg · 0,21 m³'))).toBe(true);
    // Nenhum detalhe interno de vendedor vaza para o cliente
    expect(JSON.stringify(printed)).not.toContain('Caixa G');
    expect(JSON.stringify(printed)).not.toContain('cubado');
  });

  it('não imprime a seção quando o plano tem dados insuficientes', () => {
    const plan = makeFreightPlan({ status: 'dados_insuficientes' });
    generateKitPDF({ kitState: makeState(), kitQuantity: 1, freightPlan: plan });

    const printed = textCalls.flat().map((v) => JSON.stringify(v));
    expect(printed.some((t) => t.includes('Volumes para transporte'))).toBe(false);
  });

  it('não quebra sem plano de frete (comportamento atual)', () => {
    expect(() =>
      generateKitPDF({ kitState: makeState({ items: [makeItem()] }), kitQuantity: 1 }),
    ).not.toThrow();
    const printed = textCalls.flat().map((v) => JSON.stringify(v));
    expect(printed.some((t) => t.includes('Volumes para transporte'))).toBe(false);
  });
});

/** Textos impressos fora das tabelas (cabeçalho, KPIs, avisos...). */
function printedTexts(): string[] {
  return textCalls
    .flat()
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .filter((v): v is string => typeof v === 'string');
}

describe('E747 — nome do cliente no PDF do kit', () => {
  it('com cliente escolhido imprime "Cliente: <nome>" no cabeçalho', () => {
    generateKitPDF({
      kitState: makeState({ box: makeBox(), items: [makeItem()] }),
      kitQuantity: 1,
      clientLabel: 'Cliente Teste E747',
    });

    const textos = printedTexts();
    const linha = textos.find((t) => t.includes('Cliente Teste E747'));
    expect(linha).toBe('Cliente: Cliente Teste E747');
    // A linha do cliente é desenhada no cabeçalho (y ≈ 33mm, dentro da barra azul).
    expect(textCalls.filter((c) => c[0] === 'Cliente: Cliente Teste E747').length).toBe(1);
  });

  it('sem cliente não imprime nome nem rótulo "Cliente:"', () => {
    generateKitPDF({
      kitState: makeState({ box: makeBox(), items: [makeItem()] }),
      kitQuantity: 1,
    });

    const impresso = printedTexts().join('\n');
    expect(impresso).toContain('Kit Teste');
    expect(impresso).not.toContain('Cliente:');
    expect(/undefined|null/.test(impresso)).toBe(false);
  });

  it.each(['', '   ', '\t\n', null, undefined])(
    'nome em branco (%j) omite o campo',
    (clientLabel) => {
      generateKitPDF({
        kitState: makeState({ box: makeBox(), items: [makeItem()] }),
        kitQuantity: 1,
        clientLabel,
      });

      const impresso = printedTexts().join('\n');
      expect(impresso).not.toContain('Cliente:');
      expect(/undefined|null/.test(impresso)).toBe(false);
      expect(resolverClientePdf(clientLabel)).toBeNull();
    },
  );

  it('nome com 120 caracteres, acentos, "&" e "ç" sai em até 2 linhas dentro da largura útil', () => {
    const nome = `Açaí & Companhia — Cliente Teste E747 ${'ç'.repeat(90)}`;
    expect(nome.length).toBeGreaterThanOrEqual(120);

    // Stub que mede como o jsPDF real: ~2,1mm por caractere para limitar a linha.
    const splitOriginal = docStub.splitTextToSize.getMockImplementation();
    docStub.splitTextToSize.mockImplementation((text: string, size: number) => {
      const maxChars = Math.floor(size / 2.1);
      const partes: string[] = [];
      for (let i = 0; i < text.length; i += maxChars) partes.push(text.slice(i, i + maxChars));
      return partes;
    });
    try {
      generateKitPDF({
        kitState: makeState({ box: makeBox(), items: [makeItem()] }),
        kitQuantity: 1,
        clientLabel: nome,
      });
    } finally {
      docStub.splitTextToSize.mockImplementation(splitOriginal);
    }

    // Largura útil = 182mm (A4 210 - 2x14mm de margem) menos o prefixo medido pelo stub (20).
    expect(docStub.splitTextToSize).toHaveBeenCalledWith(nome, 162);
    const textos = printedTexts();
    const primeira = textos.find((t) => t.startsWith('Cliente: '));
    expect(primeira).toBeDefined();
    expect(primeira).toContain('Açaí & Companhia — Cliente Teste E747');
    // O nome completo quebrado em 2 linhas, sem passar da largura útil.
    expect(primeira!.length).toBeLessThanOrEqual('Cliente: '.length + 87);
    expect(resolverClientePdf(nome)).toBe(nome.replace(/\s+/g, ' ').trim());
  });

  it('nome maior que duas linhas é abreviado com reticências na segunda linha', () => {
    const splitOriginal = docStub.splitTextToSize.getMockImplementation();
    docStub.splitTextToSize.mockImplementation((text: string) => {
      const partes: string[] = [];
      for (let i = 0; i < text.length; i += 40) partes.push(text.slice(i, i + 40));
      return partes.slice(0, 6);
    });
    const textoLongo = `Cliente Teste E747 ${'longo '.repeat(20)}`.trim();
    try {
      // Acima da largura: cada linha medida pelos 182mm reais (o stub devolve 20).
      docStub.getTextWidth.mockImplementation((t: string) => (t === 'Cliente: ' ? 15 : t.endsWith('…') ? 200 : t.length * 2.1));
      generateKitPDF({
        kitState: makeState({ box: makeBox(), items: [makeItem()] }),
        kitQuantity: 1,
        clientLabel: textoLongo,
      });
    } finally {
      docStub.splitTextToSize.mockImplementation(splitOriginal);
      docStub.getTextWidth.mockImplementation(() => 20);
    }

    // A segunda linha é a continuação (sem prefixo) e termina com o corte.
    const textos = printedTexts();
    // O texto é desenhado em até 2 linhas do cabeçalho (a 1ª começa com o nome).
    const inicio = textos.findIndex((t) => t.startsWith('Cliente: Cliente Teste E747 longo'));
    expect(inicio).toBeGreaterThanOrEqual(0);
    expect(textos[inicio + 1].endsWith('…')).toBe(true);
    expect(textos[inicio + 1].startsWith('Cliente: ')).toBe(false);
    expect(textos.filter((t) => t.startsWith('Cliente: ')).length).toBe(1);
  });

  it('repetido: duas gerações do mesmo kit trazem o nome uma vez em cada, igual', () => {
    const opts = {
      kitState: makeState({ box: makeBox(), items: [makeItem()] }),
      kitQuantity: 1,
      clientLabel: 'Cliente Teste E747',
    };
    generateKitPDF(opts);
    const primeiro = printedTexts().filter((t) => t.includes('Cliente Teste E747'));
    textCalls.length = 0;
    generateKitPDF(opts);
    const segundo = printedTexts().filter((t) => t.includes('Cliente Teste E747'));

    expect(primeiro).toEqual(['Cliente: Cliente Teste E747']);
    expect(segundo).toEqual(primeiro);
  });

  it('troca: A, depois B, depois sem cliente — cada PDF só com o seu', () => {
    const base = { kitState: makeState({ box: makeBox(), items: [makeItem()] }), kitQuantity: 1 };
    generateKitPDF({ ...base, clientLabel: 'Cliente Teste E747 A' });
    expect(printedTexts().some((t) => t === 'Cliente: Cliente Teste E747 A')).toBe(true);

    textCalls.length = 0;
    generateKitPDF({ ...base, clientLabel: 'Cliente Teste E747 B' });
    const b = printedTexts().join('\n');
    expect(b).toContain('Cliente: Cliente Teste E747 B');
    expect(b).not.toContain('Cliente Teste E747 A');

    textCalls.length = 0;
    generateKitPDF(base);
    expect(printedTexts().join('\n')).not.toContain('Cliente:');
    expect(printedTexts().join('\n')).not.toContain('Cliente Teste E747');
  });

  it('dois ao mesmo tempo: gerações com A e B não misturam os nomes', async () => {
    const base = { kitState: makeState({ box: makeBox(), items: [makeItem()] }), kitQuantity: 1 };
    const rodar = (nome: string) => {
      const antes = textCalls.length;
      generateKitPDF({ ...base, clientLabel: nome });
      return textCalls
        .slice(antes)
        .map((c) => c[0])
        .filter((v): v is string => typeof v === 'string');
    };
    const [a, b] = await Promise.all([
      Promise.resolve().then(() => rodar('Cliente Teste E747 A')),
      Promise.resolve().then(() => rodar('Cliente Teste E747 B')),
    ]);

    expect(a.join('\n')).toContain('Cliente: Cliente Teste E747 A');
    expect(a.join('\n')).not.toContain('Cliente Teste E747 B');
    expect(b.join('\n')).toContain('Cliente: Cliente Teste E747 B');
    expect(b.join('\n')).not.toContain('Cliente Teste E747 A');
  });
});

function makeFreightPlan(overrides: Partial<FreightPlan> = {}): FreightPlan {
  return {
    status: 'ok',
    volumes: [
      {
        box: {
          id: 'box-g',
          code: 'G',
          name: 'Caixa G',
          inner: { width: 40, height: 30, depth: 30 },
          outer: { width: 42, height: 32, depth: 32 },
          emptyWeightG: 400,
          maxWeightG: 30000,
          fillFactor: 0.9,
        },
        items: [{ productId: 'prod-1', quantity: 1 }],
        grossWeightG: 18400,
        cubicWeightG: { correios: 31000, rodoviario: 25000 },
        volumeM3: 0.21,
        fillRatio: 0.8,
      },
    ],
    totals: {
      boxesByCode: { G: 1 },
      grossWeightG: 18400,
      volumeM3: 0.21,
      cubicWeightG: { correios: 31000, rodoviario: 25000 },
    },
    warnings: [],
    missing: [],
    mixMode: 'misturar',
    computedAt: '2026-11-21T12:00:00.000Z',
    itemsHash: 'hash-test',
    ...overrides,
  };
}
