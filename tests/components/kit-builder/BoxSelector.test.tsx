import { fireEvent, render, screen } from '../../test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxSelector } from '@/components/kit-builder/BoxSelector';
import type { BoxFilters, KitBox, KitItem } from '@/lib/kit-builder';

const filters: BoxFilters = {};
const box = (overrides: Partial<KitBox> = {}): KitBox => ({
  id: 'box-1',
  name: 'Caixa Premium',
  sku: 'CX-001',
  imageUrl: null,
  price: 20,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8_000,
  ...overrides,
});
const item = (overrides: Partial<KitItem> = {}): KitItem => ({
  id: 'item-1',
  name: 'Caderno Executivo',
  sku: 'CE-001',
  imageUrl: null,
  price: 30,
  width: 10,
  height: 5,
  depth: 2,
  volume: 100,
  quantity: 1,
  ...overrides,
});

function renderSelector(boxes: KitBox[], kitItems: KitItem[] = []) {
  const onSelect = vi.fn();
  render(
    <BoxSelector
      boxes={boxes}
      selectedBox={null}
      kitItems={kitItems}
      isLoading={false}
      filters={filters}
      onFiltersChange={vi.fn()}
      onSelect={onSelect}
      onClear={vi.fn()}
    />,
  );
  return onSelect;
}

describe('BoxSelector', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('restaura a preferência de lista de caixas depois de remontar', () => {
    const props = {
      boxes: [box()],
      selectedBox: null,
      kitItems: [] as KitItem[],
      isLoading: false,
      filters,
      onFiltersChange: vi.fn(),
      onSelect: vi.fn(),
      onClear: vi.fn(),
    };
    const first = render(<BoxSelector {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ver em lista' }));
    first.unmount();
    render(<BoxSelector {...props} />);

    expect(screen.getByRole('button', { name: 'Ver em lista' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('explica o motivo e o que ajustar quando nenhuma caixa está disponível', () => {
    renderSelector([], [item()]);
    expect(
      screen.getByText(
        'Nenhuma caixa está disponível com os filtros atuais. Ajuste os filtros ou reveja os itens.',
      ),
    ).toBeInTheDocument();
  });

  it('explains an invalid dimension range instead of looking like an empty result', () => {
    render(
      <BoxSelector
        boxes={[box()]}
        selectedBox={null}
        kitItems={[]}
        isLoading={false}
        filters={{ minWidth: 30, maxWidth: 10 }}
        onFiltersChange={vi.fn()}
        onSelect={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /filtros avançados/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/mínimo não pode ser maior/i);
  });

  it('shows a compatibility explanation and selects a verified compatible box through an explicit action', () => {
    const compatible = box();
    const onSelect = renderSelector([compatible], [item()]);

    expect(screen.getByText('Melhor ajuste estimado')).toBeInTheDocument();
    expect(screen.getByLabelText(/ocupação estimada/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /selecionar caixa caixa premium/i }));
    expect(onSelect).toHaveBeenCalledWith(compatible);
  });

  it('does not allow an incompatible box to be selected', () => {
    const incompatible = box({ internalWidth: 5 });
    const onSelect = renderSelector([incompatible], [item({ width: 50, height: 50, depth: 50 })]);

    expect(screen.getByText('Não compatível')).toBeInTheDocument();
    const action = screen.getByRole('button', { name: /selecionar caixa caixa premium/i });
    expect(action).toBeDisabled();
    fireEvent.click(action);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('desabilita a comparação quando um filtro remove uma das caixas selecionadas', () => {
    const first = box();
    const second = box({ id: 'box-2', name: 'Caixa Kraft', sku: 'CX-002' });
    const props = {
      selectedBox: null,
      kitItems: [] as KitItem[],
      isLoading: false,
      filters,
      onFiltersChange: vi.fn(),
      onSelect: vi.fn(),
      onClear: vi.fn(),
    };
    const { rerender } = render(<BoxSelector {...props} boxes={[first, second]} />);

    fireEvent.click(screen.getByRole('button', { name: /adicionar caixa premium da comparação/i }));
    fireEvent.click(screen.getByRole('button', { name: /adicionar caixa kraft da comparação/i }));
    expect(screen.getByRole('button', { name: 'Comparar caixas' })).toBeEnabled();

    rerender(<BoxSelector {...props} boxes={[first]} />);
    expect(screen.getByRole('button', { name: 'Comparar caixas' })).toBeDisabled();
  });
});
