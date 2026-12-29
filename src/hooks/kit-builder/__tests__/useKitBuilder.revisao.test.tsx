import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKitBuilder } from '../useKitBuilder';
import type { KitBox, KitItem } from '@/lib/kit-builder';

const catalog = vi.hoisted(() => ({ items: [] as unknown[], boxes: [] as unknown[] }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@/hooks/kit-builder/useKitBuilderQueries', () => ({
  useKitBuilderQueries: () => ({
    availableBoxes: catalog.boxes,
    availableItems: catalog.items,
    completeBoxCatalog: catalog.boxes,
    completeItemCatalog: catalog.items,
    isLoadingBoxes: false,
    isLoadingItems: false,
    boxError: null,
    itemError: null,
    refetchBoxes: vi.fn(),
    refetchItems: vi.fn(),
    boxFilters: {},
    setBoxFilters: vi.fn(),
    itemFilters: {},
    setItemFilters: vi.fn(),
  }),
}));

const box: KitBox = {
  id: 'box-a',
  name: 'Caixa A',
  sku: 'CX-A',
  imageUrl: null,
  price: 10,
  internalWidth: 10,
  internalHeight: 10,
  internalDepth: 10,
  internalVolume: 1000,
};
const item: KitItem = {
  id: 'item-a',
  name: 'Caneca',
  sku: 'CAN',
  imageUrl: null,
  price: 20,
  width: 9,
  height: 9,
  depth: 9,
  volume: 729,
  quantity: 1,
};
const other: KitItem = { ...item, id: 'item-b', name: 'Copo', sku: 'COP' };
const gravacao = {
  enabled: true,
  techniqueId: 't1',
  positionCode: 'F',
  colors: 2,
  estimatedPrice: 1,
  pricedQuantity: 1,
  totalPrice: 1,
};
const saved = (items: KitItem[], extra: Record<string, unknown> = {}) => ({
  name: 'Kit',
  kitType: 'montado' as const,
  box,
  items,
  personalization: { box: { enabled: false }, items: {} },
  kitQuantity: 1,
  ...extra,
});

beforeEach(() => {
  catalog.items = [];
  catalog.boxes = [];
});

describe('revisão do kit', () => {
  it('abre o resumo direto quando as etapas anteriores permitem', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(box));
    act(() => {
      result.current.addItem(item);
    });
    act(() => result.current.goToStep('summary'));
    expect(result.current.wizardState.currentStep).toBe('summary');
  });

  it('não abre o resumo com o kit sem caixa', () => {
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));
    act(() => {
      result.current.addItem(item);
    });
    act(() => result.current.goToStep('summary'));
    expect(result.current.wizardState.currentStep).toBe('items');
  });

  it('troca feita a partir da personalização volta para ela em kit ainda não revisado', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(box));
    act(() => result.current.nextStep());
    act(() => {
      result.current.addItem(item);
    });
    act(() => result.current.nextStep());
    expect(result.current.wizardState.currentStep).toBe('personalization');
    act(() => {
      result.current.goToStep('items');
    });
    act(() => {
      result.current.goToStep('personalization');
    });
    expect(result.current.wizardState.currentStep).toBe('personalization');
  });

  it('desfazer que troca o percurso volta para a etapa que ainda falta', () => {
    const { result } = renderHook(() => useKitBuilder({ initialFlow: 'items-first' }));
    act(() => {
      result.current.addItem(item);
    });
    expect(result.current.wizardState.currentStep).toBe('items');
    act(() => result.current.restoreKitSnapshot(saved([], { box: null, flow: 'box-first' })));
    expect(result.current.wizardState.currentStep).toBe('box');
  });
});

describe('troca de item', () => {
  it('avalia o substituto sem a linha que vai sair', () => {
    catalog.items = [other];
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.selectBox(box));
    act(() => {
      result.current.addItem(item);
    });
    expect(result.current.availableItems[0]?.compatibility?.fits).toBe(false);
    act(() => result.current.setReplaceLineId('item-a:base'));
    expect(result.current.availableItems[0]?.compatibility?.fits).toBe(true);
  });
});

describe('kit salvo antigo', () => {
  it('gravação na chave antiga passa para a linha sem ficar em dobro', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() =>
      result.current.loadKit(
        saved([item], {
          personalization: { box: { enabled: false }, items: { 'item-a': gravacao } },
        }),
      ),
    );
    expect(Object.keys(result.current.kitState.personalization.items)).toEqual(['item-a:base']);
  });

  it('medida sem marca é conferida no catálogo ao abrir', () => {
    catalog.items = [{ ...item, dimensionsKnown: false }];
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.loadKit(saved([item])));
    expect(result.current.kitState.items[0]?.dimensionsKnown).toBe(false);
    expect(result.current.kitState.validationIssues?.map((issue) => issue.code)).toContain(
      'item_dimensions_unknown',
    );
  });

  it('medida sem marca e catálogo com medida real adota a do catálogo', () => {
    catalog.items = [{ ...item, width: 2, height: 2, depth: 2, volume: 8, dimensionsKnown: true }];
    const { result } = renderHook(() => useKitBuilder());
    act(() => result.current.loadKit(saved([item])));
    expect(result.current.kitState.items[0]).toMatchObject({
      width: 2,
      volume: 8,
      dimensionsKnown: true,
    });
  });
});

describe('troca de técnica com menos cores', () => {
  it('corta a paleta junto com a quantidade de cores', () => {
    const { result } = renderHook(() => useKitBuilder());
    act(() => {
      result.current.addItem(item);
    });
    act(() =>
      result.current.setItemPersonalization('item-a:base', {
        ...gravacao,
        colors: 1,
        artworkColors: ['#000000', '#ffffff'],
      }),
    );
    expect(result.current.kitState.personalization.items['item-a:base']?.artworkColors).toEqual([
      '#000000',
    ]);
  });
});
