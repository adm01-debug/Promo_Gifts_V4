import '@testing-library/jest-dom';
import { act, cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';

// `KitAIPromptDialog` consulta o guia via `useSearchParams`; sem Router ele
// explode. Cada render ganha um MemoryRouter por padrão e quem precisar de
// rota própria passa `wrapper` (opções sobrescrevem o padrão).
const render = (ui: ReactNode, opts?: Parameters<typeof rtlRender>[1]) =>
  rtlRender(ui, {
    ...opts,
    wrapper:
      opts?.wrapper ??
      (({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>),
  });
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BoxSelector } from '../BoxSelector';
import { BoxComparisonDialog } from '../BoxComparisonDialog';
import { IdentitySuggestionButton } from '../IdentitySuggestionButton';
import { ItemCard } from '../ItemCard';
import { KitAIPromptDialog } from '../KitAIPromptDialog';
import { FavoriteToggleButton } from '../FavoriteToggleButton';
import { KitFavoritesProvider } from '../KitFavorites';
import { useKitMakerGuide } from '../KitMakerGuideHost';
import { VirtualizedKitItemList } from '../VirtualizedKitItemList';
import { KitActionsBar } from '../kit-summary/KitActionsBar';
import { KitPricingCard } from '../kit-summary/KitPricingCard';
import { KitValidationChecklist } from '../kit-summary/KitValidationChecklist';
import { filterAndSortKitItems } from '@/lib/kit-builder/item-filters';
import {
  KIT_MAKER_GUIDE_CHAPTERS,
  type KitBox,
  type KitItem,
  type KitState,
} from '@/lib/kit-builder';

const m = vi.hoisted(() => ({ edge: vi.fn(), favorite: vi.fn() }));
vi.mock('@/lib/edge/safeInvokeCall', () => ({ invokeEdge: m.edge }));
vi.mock('@/hooks/favorites/useFavoriteQuickAdd', () => ({
  useFavoriteQuickAdd: () => ({ handleFavoriteClick: m.favorite, membership: new Map() }),
}));
vi.mock('../BoxAdvancedFilters', () => ({
  BoxAdvancedFilters: ({ materials }: { materials: string[] }) => (
    <p data-testid="materials">{materials.join(',')}</p>
  ),
}));

afterEach(cleanup);

const item: KitItem = {
  id: 'i1',
  name: 'Caneca',
  sku: 'CAN',
  imageUrl: null,
  price: 5,
  width: 2,
  height: 2,
  depth: 2,
  volume: 8,
  quantity: 2,
  stock: 3,
  category: 'Caneca',
};
const box = (id: string, name: string, extra: Partial<KitBox> = {}): KitBox => ({
  id,
  name,
  sku: id,
  imageUrl: null,
  price: 10,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8000,
  dimensionsKnown: true,
  ...extra,
});

const selector = (boxes: KitBox[], props: Record<string, unknown> = {}) => (
  <BoxSelector
    boxes={boxes}
    selectedBox={null}
    kitItems={[{ ...item, quantity: 1 }]}
    isLoading={false}
    filters={{}}
    onFiltersChange={() => undefined}
    onSelect={() => undefined}
    onClear={() => undefined}
    {...props}
  />
);

describe('escolha da caixa', () => {
  it('afirma só as dimensões, não o material', () => {
    render(selector([box('a', 'Alfa')]));
    expect(screen.getByText('Dimensões verificadas')).toBeInTheDocument();
    expect(screen.queryByText(/Material e dimensões/)).not.toBeInTheDocument();
  });

  it('o selo de melhor ajuste fica na caixa recomendada em qualquer ordem', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(
      selector([
        box('z', 'Zulu', {
          internalVolume: 12,
          internalWidth: 2,
          internalHeight: 2,
          internalDepth: 3,
        }),
        box('a', 'Alfa'),
      ]),
    );
    // O `pointerdown` do Radix não abre o menu no jsdom; o teclado é o caminho
    // real do componente e não depende de layout.
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Ordenar' }), { key: 'Enter' });
    await user.click(await screen.findByRole('option', { name: 'Nome' }));
    const badge = screen.getByText('Melhor ajuste estimado');
    expect(badge.closest('.rounded-xl')).toHaveTextContent('Zulu');
  });

  it('empate total na comparação não elege vencedora', () => {
    const tied = (id: string) => ({
      box: box(id, `Caixa ${id}`),
      status: 'compatible' as const,
      usagePercent: 70,
      availableVolume: 100,
      compatibility: { fits: true, confidence: 'verified' as const },
    });
    render(
      <BoxComparisonDialog
        open
        onOpenChange={() => undefined}
        recommendations={[tied('A'), tied('B')]}
        recommendedBoxId="A"
        onSelect={() => undefined}
      />,
    );
    expect(screen.queryByText('Melhor ajuste estimado')).not.toBeInTheDocument();
    expect(screen.getByText(/Empate em ocupação e preço com Caixa B/)).toBeInTheDocument();
  });

  it('ordena os materiais pela quantidade de caixas', async () => {
    const user = userEvent.setup();
    render(
      selector([
        box('a', 'A', { material: 'Aço' }),
        box('b', 'B', { material: 'Kraft' }),
        box('c', 'C', { material: 'Kraft' }),
      ]),
    );
    await user.click(screen.getByRole('button', { name: /filtros/i }));
    expect(screen.getByTestId('materials')).toHaveTextContent('Kraft,Aço');
  });

  it('não avisa que falta caixa enquanto carrega ou quando a consulta falhou', () => {
    const view = render(selector([], { isLoading: true }));
    expect(screen.queryByText(/Nenhuma caixa está disponível/)).not.toBeInTheDocument();
    view.rerender(selector([], { errorMessage: 'offline' }));
    expect(screen.queryByText(/Nenhuma caixa está disponível/)).not.toBeInTheDocument();
  });
});

describe('lista de itens', () => {
  it('a linha do item quebra em tela estreita em vez de espremer o nome', () => {
    render(
      <TooltipProvider>
        <ItemCard
          item={{ ...item, compatibility: null }}
          view="list"
          isSelected={false}
          boxSelected={false}
          onAdd={() => undefined}
          onRemove={() => undefined}
        />
      </TooltipProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Caneca' }).closest('.flex-wrap')).not.toBeNull();
  });

  it('a primeira janela virtual segue as colunas da largura de tablet', () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('768'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const items = Array.from({ length: 60 }, (_, i) => ({
      ...item,
      id: `p${i}`,
      compatibility: null,
    }));
    render(<VirtualizedKitItemList items={items} view="grid" renderItem={(i) => i.id} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    window.matchMedia = original;
  });

  it('o filtro de categoria usa o mesmo critério da contagem do chip', () => {
    const catalog = [item, { ...item, id: 'i2', category: 'Porta caneca' }].map((entry) => ({
      ...entry,
      compatibility: null,
    }));
    expect(filterAndSortKitItems(catalog, { category: 'Caneca' }).map((i) => i.id)).toEqual(['i1']);
  });

  it('o coração grava nos favoritos sincronizados', async () => {
    const user = userEvent.setup();
    render(
      <KitFavoritesProvider>
        <FavoriteToggleButton productId="i1" productName="Caneca" price={5} />
      </KitFavoritesProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Favoritar Caneca' }));
    expect(m.favorite).toHaveBeenCalledWith(
      { id: 'i1', price: 5 },
      expect.objectContaining({ shiftKey: true }),
    );
  });
});

const kitState: KitState = {
  name: 'Kit',
  kitType: 'montado',
  box: box('a', 'Alfa'),
  items: [item],
  personalization: { box: { enabled: false }, items: {} },
  totalItemsVolume: 16,
  availableVolume: 0,
  volumeUsagePercent: 1,
  totalWeight: 0,
  boxPrice: 10,
  itemsPrice: 10,
  personalizationPrice: 0,
  totalPrice: 20,
  isValid: true,
  validationErrors: [],
  validationIssues: [],
};

describe('resumo do kit', () => {
  it('no modo "Por kit" mostra a quantidade de um kit', async () => {
    const user = userEvent.setup();
    render(<KitPricingCard kitState={kitState} kitQuantity={10} onKitQuantityChange={vi.fn()} />);
    expect(screen.getByText(/\(20x/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Por kit' }));
    expect(screen.getByText(/\(2x/)).toBeInTheDocument();
    expect(screen.queryByText(/\(20x/)).not.toBeInTheDocument();
  });

  it('não promete cálculo de tributos', () => {
    render(<KitPricingCard kitState={kitState} kitQuantity={1} onKitQuantityChange={vi.fn()} />);
    expect(screen.getByText('Frete e tributos não incluídos neste total.')).toBeInTheDocument();
  });

  it('encaixe fica pendente enquanto há medida desconhecida', () => {
    render(
      <KitValidationChecklist
        stockStatus="available"
        kitState={{
          ...kitState,
          isValid: false,
          validationIssues: [
            {
              code: 'item_dimensions_unknown',
              category: 'cadastral',
              message: 'sem medida',
              target: 'items',
            },
          ],
        }}
      />,
    );
    expect(screen.getByText(/encaixe, volume e peso/).closest('li')).toHaveAttribute(
      'data-state',
      'pending',
    );
  });

  const bar = (props: Record<string, unknown>) => (
    <KitActionsBar
      isValid
      kitName="Kit"
      kitQuantity={1}
      unitPrice={1}
      total={1}
      items={[]}
      onExportPDF={vi.fn()}
      {...props}
    />
  );

  it.each([
    ['o frete ainda calcula', { isFreightLoading: true }],
    ['o kit está inválido', { isValid: false }],
    ['o estoque não basta', { hasStockIssues: true, stockStatus: 'unavailable' }],
  ])('não deixa exportar o PDF quando %s', (_label, props) => {
    render(bar(props));
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeDisabled();
  });

  it('libera o PDF com o kit conferido', () => {
    render(bar({ stockStatus: 'available' }));
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeEnabled();
  });
});

describe('identidade sugerida', () => {
  it('não sobra para o kit novo e mostra o ícone sugerido', async () => {
    const user = userEvent.setup();
    m.edge.mockResolvedValue({
      data: { suggestion: { tag: 'Lançamento', color: '#ff0000', icon: 'Rocket' } },
      error: null,
    });
    const view = (name: string) => (
      <IdentitySuggestionButton kitName={name} items={[]} onApply={vi.fn()} />
    );
    const { rerender, container } = render(view('Kit A'));
    await user.click(screen.getByRole('button', { name: 'Sugerir identidade' }));
    await screen.findByText('Lançamento');
    expect(container.querySelector('svg.lucide-rocket')).not.toBeNull();
    rerender(view(''));
    rerender(view('Kit B'));
    await waitFor(() => expect(screen.queryByText('Lançamento')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Sugerir identidade' })).toBeInTheDocument();
  });
});

describe('sugestão por IA', () => {
  it('aplica o mesmo nome que mostrou', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    m.edge.mockResolvedValue({
      data: {
        suggestion: {
          kit_type: 'montado',
          // O contrato exige 1-4 palavras de caixa e 3-6 de item; o mock
          // anterior vinha vazio e o schema descartava a resposta inteira.
          box_keywords: ['Alfa'],
          item_keywords: ['Caneca', 'brinde', 'souvenir'],
          target_price_brl: { min: 0, max: 500 },
          narrative: 'Kit',
          title: 'Kit sugerido',
        },
      },
      error: null,
    });
    render(
      <KitAIPromptDialog
        catalogItems={[{ ...item, quantity: 1 }]}
        catalogBoxes={[box('a', 'Alfa')]}
        onApply={onApply}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Montar com IA/ }));
    await user.type(screen.getByPlaceholderText(/Kit para onboarding/), 'Kit de boas-vindas');
    await user.click(screen.getByRole('button', { name: /Gerar sugestões/ }));
    const title = (await screen.findByRole('heading', { level: 3, name: /^Kit sugerido/ }))
      .textContent;
    await user.click(screen.getByRole('button', { name: /Usar esta composição/ }));
    expect(onApply.mock.calls[0]?.[1].name).toBe(title);
  });
});

describe('guia do Kit Maker', () => {
  it('abre no capítulo pedido pelo link', () => {
    const chapter = KIT_MAKER_GUIDE_CHAPTERS.find((entry) => entry.id === 'summary');
    function Host() {
      const { guideDialog } = useKitMakerGuide();
      return <>{guideDialog}</>;
    }
    act(() => {
      render(<Host />, {
        wrapper: ({ children }: { children: ReactNode }) => (
          <MemoryRouter initialEntries={['/montar-kit?guia=summary']}>{children}</MemoryRouter>
        ),
      });
    });
    expect(screen.getByRole('heading', { level: 3, name: chapter?.title })).toBeInTheDocument();
  });
});
