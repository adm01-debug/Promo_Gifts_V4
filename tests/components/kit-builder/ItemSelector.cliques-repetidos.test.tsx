/** Catálogo de itens ligado ao estado real do kit: cliques repetidos não duplicam linha nem perdem unidade. */
import { fireEvent, render, screen } from '../../test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ItemSelector } from '@/components/kit-builder/ItemSelector';
import { useKitBuilder } from '@/hooks/kit-builder/useKitBuilder';
import type { KitBox, KitItem } from '@/lib/kit-builder';

vi.mock('@/components/kit-builder/KitSmartSuggestions', () => ({
  KitSmartSuggestions: () => null,
}));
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

const caixa: KitBox = {
  id: 'box-1',
  name: 'Caixa',
  sku: 'CX',
  imageUrl: null,
  price: 10,
  internalWidth: 30,
  internalHeight: 20,
  internalDepth: 15,
  internalVolume: 9000,
  dimensionsKnown: true,
};
const caneta: KitItem & { compatibility: null } = {
  id: 'p1',
  name: 'Caneta',
  sku: 'CAN',
  imageUrl: null,
  price: 7.99,
  quantity: 1,
  width: 1,
  height: 1,
  depth: 14,
  volume: 14,
  dimensionsKnown: true,
  compatibility: null,
};

let linhas: KitItem[] = [];

function Montagem({ comCaixa }: { comCaixa: boolean }) {
  const kit = useKitBuilder({ initialFlow: 'items-first' });
  linhas = kit.kitState.items;
  return (
    <>
      {comCaixa && <button onClick={() => kit.selectBox(caixa)}>usar caixa</button>}
      <ItemSelector
        items={[caneta]}
        selectedItems={kit.kitState.items}
        isLoading={false}
        filters={{}}
        onFiltersChange={vi.fn()}
        onAddItem={kit.addItem}
        onRemoveItem={kit.removeItem}
        onUpdateQuantity={kit.updateItemQuantity}
        onUpdateVariant={vi.fn()}
        boxSelected={kit.kitState.box !== null}
      />
    </>
  );
}

describe('ItemSelector — cliques repetidos', () => {
  beforeEach(() => {
    localStorage.clear();
    linhas = [];
  });

  it.each([false, true])('com caixa escolhida: %s', (comCaixa) => {
    render(
      <TooltipProvider>
        <Montagem comCaixa={comCaixa} />
      </TooltipProvider>,
    );
    if (comCaixa) fireEvent.click(screen.getByRole('button', { name: 'usar caixa' }));
    const cartao = screen.getByTestId('item-option');

    fireEvent.click(screen.getByRole('button', { name: /^adicionar$/i }));
    expect(linhas.map((l) => l.quantity)).toEqual([1]);

    fireEvent.click(cartao);
    fireEvent.click(cartao);
    expect(linhas.map((l) => [l.id, l.quantity])).toEqual([['p1', 3]]);
  });
});
