import { act, renderHook as rtlRenderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';

// A revisao passou a consultar a rota (?guia=) via useSearchParams.
const renderHook = <T,>(cb: () => T) =>
  rtlRenderHook(cb, { wrapper: ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter> });
import { describe, expect, it, vi } from 'vitest';
import { getKitItemLineId, type KitBox, type KitItem } from '@/lib/kit-builder';

vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitBuilderQueries: () => ({
    availableBoxes: [],
    availableItems: [],
    completeBoxCatalog: [],
    completeItemCatalog: [],
    isLoadingBoxes: false,
    isLoadingItems: false,
    boxError: null,
    itemError: null,
    refetchBoxes: vi.fn(),
    refetchItems: vi.fn(),
    boxFilters: {},
    itemFilters: {},
    setBoxFilters: vi.fn(),
    setItemFilters: vi.fn(),
  }),
}));

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));

const box: KitBox = {
  id: 'box-1',
  name: 'Caixa interna conhecida',
  sku: 'CX-1',
  imageUrl: null,
  price: 10,
  internalWidth: 30,
  internalHeight: 20,
  internalDepth: 15,
  internalVolume: 9000,
  dimensionsKnown: true,
};

const item: KitItem = {
  id: 'item-1',
  name: 'Caneta',
  sku: 'CAN-1',
  imageUrl: null,
  price: 5,
  width: 1,
  height: 1,
  depth: 15,
  volume: 15,
  quantity: 1,
  dimensionsKnown: true,
};

describe('useKitBuilder — fluxos de montagem', () => {
  it('permite compor itens antes da caixa e preserva a composição ao trocar embalagem', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));

    expect(result.current.wizardState.flow).toBe('items-first');
    expect(result.current.wizardState.currentStep).toBe('items');

    act(() => {
      expect(result.current.addItem(item).fits).toBe(true);
    });
    expect(result.current.kitState.items).toHaveLength(1);

    act(() => result.current.nextStep());
    expect(result.current.wizardState.currentStep).toBe('box');

    act(() => result.current.selectBox(box));
    act(() => result.current.nextStep());
    expect(result.current.wizardState.currentStep).toBe('personalization');

    act(() => result.current.clearBox());
    expect(result.current.kitState.box).toBeNull();
    expect(result.current.kitState.items).toEqual([expect.objectContaining({ id: item.id })]);
  });

  it('item sem peso cadastrado não altera o total (que já o trata como 0g)', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));

    const itemWithWeight: KitItem = { ...item, id: 'item-weight', weight: 200 };
    const itemWithoutWeight: KitItem = { ...item, id: 'item-no-weight', weight: undefined };

    act(() => result.current.addItem(itemWithWeight));
    expect(result.current.kitState.totalWeight).toBe(200);

    act(() => result.current.addItem(itemWithoutWeight));
    // O peso desconhecido contribui 0g ao total — o aviso de "estimativa
    // parcial" é responsabilidade do FreightEstimator (ver seu próprio
    // teste), não de kitState.
    expect(result.current.kitState.totalWeight).toBe(200);
  });

  it('não marca personalização como concluída só porque o resumo foi aberto', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => result.current.goToStep('summary'));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');
  });

  it('não permite revisar uma personalização habilitada sem técnica e área', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.selectBox(box);
      result.current.addItem(item);
    });
    act(() => result.current.nextStep());
    act(() => result.current.nextStep());
    act(() => {
      result.current.setItemPersonalization(item.id, { enabled: true });
    });

    expect(result.current.kitState.isValid).toBe(false);
    expect(result.current.wizardState.canProceed).toBe(false);
    expect(result.current.kitState.validationErrors).toContain(
      'Conclua técnica e área de aplicação da personalização antes de revisar',
    );
  });

  it('não avança nem marca personalização revisada com técnica e área faltando', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.selectBox(box);
      result.current.addItem(item);
    });
    act(() => result.current.nextStep());
    act(() => result.current.nextStep());
    act(() => {
      result.current.setItemPersonalization(item.id, { enabled: true, techniqueId: 'laser' });
    });
    act(() => result.current.nextStep());

    expect(result.current.wizardState.currentStep).toBe('personalization');
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');
  });

  it('volta a pendente quando técnica, área ou ativação mudam após a revisão', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.selectBox(box);
      result.current.addItem(item);
    });
    act(() => result.current.nextStep());
    act(() => result.current.nextStep());
    act(() => result.current.nextStep());
    expect(result.current.wizardState.currentStep).toBe('summary');
    expect(result.current.wizardState.completedSteps).toContain('personalization');

    const lineId = getKitItemLineId(result.current.kitState.items[0]);
    const priced = {
      enabled: true,
      techniqueId: 'laser',
      positionCode: 'front',
      estimatedPrice: 2,
      totalPrice: 2,
      pricedQuantity: 1,
    };
    act(() => result.current.setItemPersonalization(lineId, priced));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');

    act(() => result.current.prevStep());
    act(() => result.current.nextStep());
    expect(result.current.wizardState.completedSteps).toContain('personalization');

    // Atualizar só o preço não invalida a revisão.
    act(() => result.current.setItemPersonalization(lineId, { ...priced, estimatedPrice: 3 }));
    expect(result.current.wizardState.completedSteps).toContain('personalization');

    act(() => result.current.setItemPersonalization(lineId, { ...priced, positionCode: 'back' }));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');

    act(() => result.current.prevStep());
    act(() => result.current.nextStep());
    act(() => result.current.setBoxPersonalization({ enabled: true }));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');
  });

  const pricedLaser = {
    enabled: true,
    techniqueId: 'laser',
    positionCode: 'front',
    colors: 1,
    width: 4,
    height: 2,
    artworkColors: ['#000000'],
    estimatedPrice: 2,
    totalPrice: 2,
    pricedQuantity: 1,
  };

  async function reviewedKit() {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const hook = renderHook(() => useKitBuilder());
    act(() => {
      hook.result.current.selectBox(box);
      hook.result.current.addItem(item);
    });
    act(() => hook.result.current.nextStep());
    act(() => hook.result.current.nextStep());
    const lineId = getKitItemLineId(hook.result.current.kitState.items[0]);
    act(() => hook.result.current.setItemPersonalization(lineId, pricedLaser));
    act(() => hook.result.current.nextStep());
    expect(hook.result.current.wizardState.completedSteps).toContain('personalization');
    return { ...hook, lineId };
  }

  it.each([
    ['cores', { colors: 2, estimatedPrice: undefined, totalPrice: undefined }],
    ['paleta da arte', { artworkColors: ['#FF0000'] }],
    ['largura', { width: 5 }],
    ['altura', { height: 3 }],
  ])('volta a pendente quando %s muda após a revisão', async (_label, change) => {
    const { result, lineId } = await reviewedKit();
    act(() => result.current.setItemPersonalization(lineId, { ...pricedLaser, ...change }));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');
  });

  it('undo/redo invalida a revisão só quando o escopo da personalização muda', async () => {
    const { result, lineId } = await reviewedKit();
    const snapshot = (personalizationItem: typeof pricedLaser) => ({
      name: '',
      kitType: 'montado' as const,
      box,
      items: result.current.kitState.items,
      personalization: { box: { enabled: false }, items: { [lineId]: personalizationItem } },
      kitQuantity: 1,
    });

    act(() => result.current.restoreKitSnapshot(snapshot({ ...pricedLaser, estimatedPrice: 3 })));
    expect(result.current.wizardState.completedSteps).toContain('personalization');

    act(() => result.current.restoreKitSnapshot(snapshot({ ...pricedLaser, techniqueId: 'silk' })));
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');
  });

  it('"Trocar item" volta para a personalização mesmo com a revisão pendente', async () => {
    const { result, lineId } = await reviewedKit();
    act(() => result.current.prevStep());
    act(() => result.current.setItemPersonalization(lineId, { ...pricedLaser, width: 6 }));
    act(() => result.current.goToStep('items'));
    expect(result.current.wizardState.currentStep).toBe('items');
    expect(result.current.wizardState.completedSteps).not.toContain('personalization');

    act(() => result.current.goToStep('personalization'));
    expect(result.current.wizardState.currentStep).toBe('personalization');
    act(() => result.current.goToStep('summary'));
    expect(result.current.wizardState.currentStep).toBe('personalization');
  });

  it('exige preço confirmado para uma personalização habilitada', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.selectBox(box);
      result.current.addItem(item);
      result.current.setItemPersonalization('item-1:base', {
        enabled: true,
        techniqueId: 'laser',
        positionCode: 'front',
        estimatedPrice: undefined,
      });
    });

    expect(result.current.kitState.isValid).toBe(false);
    expect(result.current.kitState.validationErrors).toContain(
      'Aguarde o preço da personalização antes de revisar ou criar o orçamento',
    );
  });

  it('mantém linhas independentes para variantes diferentes do mesmo produto', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));

    act(() => result.current.addItem(item));
    act(() => {
      result.current.updateItemVariant('item-1:base', {
        id: 'variant-black',
        color: { name: 'Preto' },
      });
    });
    act(() => result.current.addItem(item));
    act(() => {
      result.current.updateItemVariant('item-1:base', {
        id: 'variant-blue',
        color: { name: 'Azul' },
      });
    });

    expect(result.current.kitState.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          lineId: 'item-1:variant-black',
          selectedVariantId: 'variant-black',
        }),
        expect.objectContaining({
          lineId: 'item-1:variant-blue',
          selectedVariantId: 'variant-blue',
        }),
      ]),
    );
  });

  it('rejeita quantidades não inteiras ou não positivas sem alterar a linha', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));

    act(() => result.current.addItem(item));
    act(() => result.current.updateItemQuantity('item-1:base', 0));
    act(() => result.current.updateItemQuantity('item-1:base', Number.NaN));
    act(() => result.current.updateItemQuantity('item-1:base', 1.5));

    expect(result.current.kitState.items).toEqual([
      expect.objectContaining({ lineId: 'item-1:base', quantity: 1 }),
    ]);
  });

  it('aplica a quantidade solicitada junto com a composição da IA', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => {
      result.current.applyAIComposition(
        {
          id: 'ai-1',
          name: 'Kit IA',
          narrative: 'Composição confirmada',
          kitType: 'montado',
          box,
          items: [item],
          unitPrice: 15,
          fitStatus: 'compatible',
        },
        50,
      );
    });

    expect(result.current.kitQuantity).toBe(50);
    expect(result.current.kitState.items).toHaveLength(1);
  });

  it('restaura o fluxo persistido sem inferi-lo do passo de revisão', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'box-first' }));

    act(() => {
      result.current.loadKit({
        name: 'Rascunho iniciado pelos itens',
        kitType: 'montado',
        box,
        items: [item],
        personalization: { box: { enabled: false }, items: {} },
        kitQuantity: 1,
        flow: 'items-first',
      });
    });

    expect(result.current.wizardState.currentStep).toBe('summary');
    expect(result.current.wizardState.flow).toBe('items-first');
  });

  it.each([
    ['box', { box: null, items: [item] }],
    ['items', { box, items: [] }],
  ] as const)('"Corrigir" volta do resumo ao passo %s pendente', async (target, composition) => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());
    act(() => {
      result.current.loadKit({
        name: 'Rascunho incompleto',
        kitType: 'montado',
        ...composition,
        personalization: { box: { enabled: false }, items: {} },
        kitQuantity: 1,
      });
    });
    expect(result.current.wizardState.completedSteps).not.toContain(target);

    act(() => result.current.goToStep(target));
    expect(result.current.wizardState.currentStep).toBe(target);
  });

  it('não salta para um passo posterior ainda não concluído', async () => {
    const { useKitBuilder } = await import('@/hooks/kit-builder/useKitBuilder');
    const { result } = renderHook(() => useKitBuilder());

    act(() => result.current.goToStep('summary'));
    act(() => result.current.goToStep('items'));
    expect(result.current.wizardState.currentStep).toBe('box');
  });
});
