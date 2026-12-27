/**
 * Matriz de aceite do Mockup — GRUPO 2 (A03–A04): variante/foto e Pantone alterado.
 *
 * A03 — reabrir o rascunho devolve a variante, a cor e a foto escolhidas, e é essa
 *       foto que vai para a geração (não a primeira foto do produto).
 * A04 — trocar o Pantone confirma o código do vendedor, mantém a sugestão original
 *       ao lado e é o código novo que sai no documento.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { waitFor, act } from '@testing-library/react';

// Observação (não é o comportamento testado): sonner com `warning`, ausente no helper global.
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  }),
  Toaster: () => null,
}));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/lib/image-converter', () => ({
  needsConversion: vi.fn(() => false),
  ensureSupportedFormat: vi.fn(async (f: File) => f),
}));
vi.mock('@/utils/image-utils', () => ({ getCdnUrl: (url: string) => url }));
vi.mock('@/lib/personalization/adapters', () => ({
  adaptTabelaPrecoRows: (rows: unknown[]) => rows,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'fixture-user-id' } }) }));
vi.mock('@/components/mockup/mockupWizardStep', () => ({ getMockupWizardStep: () => 'product' }));
vi.mock('@/components/mockup/MockupSuccessToast', () => ({ showMockupSuccessToast: vi.fn() }));
vi.mock('@/components/mockup/techniqueColorUtils', () => ({
  classifyTechnique: () => 'other',
  techniqueNeedsColorConfig: () => false,
}));
// Dependências do hook — não é o comportamento sob teste.
// Só os dois hooks de dados são trocados; o resto do módulo (ex.: `resolveTechnique`) segue real.
vi.mock('@/hooks/mockup/useMockupTechniques', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/mockup/useMockupTechniques')>()),
  useFilteredTechniques: () => [],
  useProductCustomizationOptionsForMockup: () => ({ data: null }),
}));
// Mock parcial: o estrato "por área" é o módulo REAL (mantém a lógica de qual área é dona
// da análise) sobre a análise base stubada no caminho direto. O índice NÃO é espalhado de
// propósito: ele carrega todo o estrato de simulação (client incluso). Logo, export novo do
// módulo por área já está coberto; hook novo que o gerador passe a importar do índice ainda
// exige acrescentá-lo aqui.
vi.mock('@/hooks/simulation/useLogoColorAnalysis', () => ({
  useLogoColorAnalysis: () => ({
    colors: [],
    isAnalyzing: false,
    error: null,
    analyzeImage: vi.fn(),
    clearAnalysis: vi.fn(),
    updatePantone: vi.fn(),
  }),
}));
vi.mock('@/hooks/simulation', async () => ({
  ...(await import('@/hooks/simulation/useLogoColorAnalysisByArea')),
  useLogoColorAnalysis: () => ({
    colors: [],
    isAnalyzing: false,
    error: null,
    analyzeImage: vi.fn(),
    clearAnalysis: vi.fn(),
    updatePantone: vi.fn(),
  }),
  usePositionHistory: () => ({
    setOnApply: vi.fn(),
    pushState: vi.fn(),
    clear: vi.fn(),
    canRedo: false,
  }),
}));
vi.mock('@/hooks/mockup/mockupGenerationService', () => ({
  createDefaultArea: () => ({
    id: 'fixture-default-area',
    name: 'FIXTURE-AREA',
    positionX: 50,
    positionY: 50,
    logoWidth: 5,
    logoHeight: 3,
    logoPreview: null,
  }),
  fetchMockupHistory: vi.fn().mockResolvedValue([]),
  saveMockupToDb: vi.fn().mockResolvedValue('fixture-record-id'),
  generateMockupApi: vi.fn().mockResolvedValue({
    singleUrl: 'https://fixture.invalid/mockup.png',
    batchResults: [],
  }),
  downloadMockupAsPdf: vi.fn().mockResolvedValue(undefined),
  deleteMockupFromDb: vi.fn().mockResolvedValue(undefined),
}));

// Pontos controláveis: rascunho, catálogo de técnicas e produto do CRM.
const { mockLoadDraft, mockSaveDraft, mockClearDraft, mockGetProductById, mockDbInvoke } =
  vi.hoisted(() => ({
    mockLoadDraft: vi.fn(),
    mockSaveDraft: vi.fn(),
    mockClearDraft: vi.fn(),
    mockGetProductById: vi.fn(),
    mockDbInvoke: vi.fn(),
  }));

vi.mock('@/hooks/mockup/useMockupDraft', () => ({
  useMockupDraft: () => ({
    saveDraft: mockSaveDraft,
    loadDraft: mockLoadDraft,
    clearDraft: mockClearDraft,
    isSaving: false,
    isLoading: false,
    lastSaved: null,
    error: null,
  }),
}));
vi.mock('@/contexts/ProductsContext', () => ({
  useProductsContext: () => ({ getProductById: mockGetProductById, products: [] }),
}));
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: mockDbInvoke }));
vi.mock('@/lib/edge/safeInvokeCall', () => ({
  invokeEdge: vi.fn(() =>
    Promise.resolve({ data: { colors: [{ name: 'Azul', hex: '#0047AB' }] }, error: null }),
  ),
  newIdempotencyKey: () => 'fixture-key',
}));

import { renderHookWithProviders } from '../../../hooks/_helpers/render-hook-providers';
import { renderHook } from '@testing-library/react';
import { useMockupGenerator } from '@/hooks/mockup/useMockupGenerator';
import { pantoneDocumentName } from '@/utils/pantoneLabel';
import { PRODUTO_FIXTURE, RASCUNHO_MARCA_CLIENTE } from './grupo1.fixtures';

const FOTO_AZUL = 'https://fixture.invalid/produtos/fixture-azul.png';
const VARIANTE_AZUL = { id: 'fixture-variante-azul', product_id: PRODUTO_FIXTURE.id };

beforeEach(() => {
  vi.clearAllMocks();
  mockSaveDraft.mockResolvedValue(undefined);
  mockClearDraft.mockResolvedValue(undefined);
  mockDbInvoke.mockResolvedValue({ records: [], count: 0 });
  mockGetProductById.mockImplementation((id: string) =>
    id === PRODUTO_FIXTURE.id ? PRODUTO_FIXTURE : null,
  );
});

describe('A03 — variante e foto escolhidas sobrevivem à reabertura', () => {
  it('restaura variante, cor e foto, e a geração usa essa foto', async () => {
    mockLoadDraft.mockResolvedValue({
      ...RASCUNHO_MARCA_CLIENTE,
      selection: {
        productId: PRODUTO_FIXTURE.id,
        variant: VARIANTE_AZUL,
        colorName: 'FIXTURE-AZUL',
        colorHex: '#0047AB',
        imageUrl: FOTO_AZUL,
      },
    });

    const { result } = renderHookWithProviders(() => useMockupGenerator());

    await waitFor(() => expect(result.current.productSelection?.imageUrl).toBe(FOTO_AZUL));
    expect(result.current.productSelection?.variant?.id).toBe(VARIANTE_AZUL.id);
    expect(result.current.productSelection?.colorName).toBe('FIXTURE-AZUL');
    expect(result.current.productSelection?.colorHex).toBe('#0047AB');
    expect(result.current.getProductImage()).toBe(FOTO_AZUL);
  });
});

describe('A04 — Pantone alterado pelo vendedor', () => {
  it('o código novo fica confirmado, a sugestão é preservada e o documento leva o novo', async () => {
    vi.stubGlobal(
      'Image',
      class {
        width = 10;
        height = 10;
        onload: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { useLogoColorAnalysis } = await vi.importActual<
      typeof import('@/hooks/simulation/useLogoColorAnalysis')
    >('@/hooks/simulation/useLogoColorAnalysis');
    const { result } = renderHook(() => useLogoColorAnalysis());

    await act(async () => {
      await result.current.analyzeImage('data:image/png;base64,FIXTURE');
    });
    const sugerido = result.current.colors[0]?.pantoneMatch.pantoneCode ?? '';
    expect(pantoneDocumentName(result.current.colors[0] ?? {})).toBe(`${sugerido} (sugestão)`);

    act(() => result.current.updatePantone(0, 'FIXTURE 286 C'));

    expect(result.current.colors[0]).toMatchObject({
      selectedPantone: 'FIXTURE 286 C',
      confirmed: true,
      pantoneMatch: { pantoneCode: sugerido },
    });
    expect(pantoneDocumentName(result.current.colors[0] ?? {})).toBe('FIXTURE 286 C');
    vi.unstubAllGlobals();
  });
});
