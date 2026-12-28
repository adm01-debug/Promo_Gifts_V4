import { fireEvent, render, screen } from '../../test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxSelector } from '@/components/kit-builder/BoxSelector';
import type { BoxFilters, KitBox, KitItem } from '@/lib/kit-builder';

const box: KitBox = {
  id: 'box-1',
  name: 'Caixa Premium',
  sku: 'CX-001',
  imageUrl: null,
  price: 20,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8_000,
};
const item: KitItem = {
  id: 'item-1',
  name: 'Caderno',
  sku: 'CE-001',
  imageUrl: null,
  price: 30,
  width: 10,
  height: 5,
  depth: 2,
  volume: 100,
  quantity: 1,
};

function renderSelector(
  filters: BoxFilters = {},
  kitItems: KitItem[] = [],
  onFiltersChange = vi.fn(),
  caixa: KitBox = box,
) {
  const props = {
    boxes: [caixa],
    selectedBox: null,
    kitItems,
    isLoading: false,
    onFiltersChange,
    onSelect: vi.fn(),
    onClear: vi.fn(),
  };
  const view = render(<BoxSelector {...props} filters={filters} />);
  return {
    onFiltersChange,
    refiltrar: (novos: BoxFilters) => view.rerender(<BoxSelector {...props} filters={novos} />),
  };
}

const campo = () => screen.getByPlaceholderText('Buscar caixa ou embalagem...');

describe('BoxSelector — busca por texto', () => {
  beforeEach(() => window.localStorage.clear());

  it('manda o texto digitado junto dos filtros que já existiam, e vazio vira sem busca', () => {
    const { onFiltersChange } = renderSelector({ boxType: 'rígida' });
    fireEvent.change(campo(), { target: { value: 'kraft' } });
    expect(campo()).toHaveValue('kraft');
    expect(onFiltersChange).toHaveBeenLastCalledWith({ boxType: 'rígida', search: 'kraft' });
    fireEvent.change(campo(), { target: { value: '' } });
    expect(onFiltersChange).toHaveBeenLastCalledWith({ boxType: 'rígida', search: undefined });
  });

  it('mostra a busca aplicada de fora (IA ou jornada salva) e limpa quando ela sai', () => {
    const { refiltrar } = renderSelector({ search: 'cortiça' });
    expect(campo()).toHaveValue('cortiça');
    refiltrar({});
    expect(campo()).toHaveValue('');
  });
});

describe('BoxSelector — medida que falta nunca vira compatibilidade confirmada', () => {
  beforeEach(() => window.localStorage.clear());

  it.each([
    ['item sem dimensão confirmada', [{ ...item, dimensionsKnown: false }], box],
    ['caixa sem dimensão confirmada', [item], { ...box, dimensionsKnown: false }],
  ])('%s', (_nome, itens, caixa) => {
    renderSelector({}, itens, vi.fn(), caixa);
    expect(screen.getAllByText('Validação pendente').length).toBeGreaterThan(0);
    expect(screen.queryByText('Melhor ajuste estimado')).not.toBeInTheDocument();
    expect(screen.queryByText('Compatível com todos os itens')).not.toBeInTheDocument();
    expect(screen.queryByText('Comporta todos os itens')).not.toBeInTheDocument();
    expect(screen.queryByText('Material e dimensões verificados')).not.toBeInTheDocument();
  });
});
