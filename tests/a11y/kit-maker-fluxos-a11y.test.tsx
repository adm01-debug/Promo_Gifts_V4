/**
 * axe (WCAG 2.1 AA) nas etapas de caixa, itens e comparação do Kit Maker, e a
 * escolha da caixa só com o teclado.
 */
import { fireEvent, render, screen } from '../test-utils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from './axe-helper';
import { BoxSelector } from '@/components/kit-builder/BoxSelector';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ItemSelector } from '@/components/kit-builder/ItemSelector';
import type { KitBox, KitItem } from '@/lib/kit-builder';

vi.mock('@/components/kit-builder/KitSmartSuggestions', () => ({
  KitSmartSuggestions: () => null,
}));

const caixa = (id: string, nome: string): KitBox => ({
  id,
  name: nome,
  sku: id,
  imageUrl: null,
  price: 20,
  internalWidth: 20,
  internalHeight: 20,
  internalDepth: 20,
  internalVolume: 8_000,
});
const item: KitItem & { compatibility: null } = {
  id: 'p1',
  name: 'Caderno',
  sku: 'CAD',
  imageUrl: null,
  price: 25,
  quantity: 1,
  category: 'Escritório',
  width: 18,
  height: 12,
  depth: 1,
  volume: 216,
  compatibility: null,
};
const caixas = [caixa('b1', 'Caixa Premium'), caixa('b2', 'Caixa Kraft')];

const caixaProps = {
  boxes: caixas,
  selectedBox: null,
  kitItems: [item],
  isLoading: false,
  filters: {},
  onFiltersChange: vi.fn(),
  onSelect: vi.fn(),
  onClear: vi.fn(),
};

describe('Kit Maker — acessibilidade dos fluxos', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it.each(['Ver em grade', 'Ver em lista'])('etapa da caixa, %s', async (modo) => {
    const { container } = render(<BoxSelector {...caixaProps} />);
    fireEvent.click(screen.getByRole('button', { name: modo }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it('etapa da caixa com filtros avançados abertos', async () => {
    const { container } = render(<BoxSelector {...caixaProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'SlidersHorizontal' }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it('caixa já escolhida', async () => {
    const { container } = render(<BoxSelector {...caixaProps} selectedBox={caixas[0]!} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([[[]], [[item]]])('etapa dos itens (%#)', async (selecionados) => {
    const { container } = render(
      <TooltipProvider>
        <ItemSelector
          items={[item]}
          selectedItems={selecionados}
          isLoading={false}
          filters={{}}
          onFiltersChange={vi.fn()}
          onAddItem={() => ({ fits: true })}
          onRemoveItem={vi.fn()}
          onUpdateQuantity={vi.fn()}
          onUpdateVariant={vi.fn()}
          boxSelected
        />
      </TooltipProvider>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('escolhe a caixa só com Tab e Enter', async () => {
    const user = userEvent.setup();
    render(<BoxSelector {...caixaProps} />);
    const botao = screen.getByRole('button', { name: /selecionar caixa caixa premium/i });
    for (let i = 0; i < 60 && document.activeElement !== botao; i++) await user.tab();
    expect(botao).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(caixaProps.onSelect).toHaveBeenCalledWith(caixas[0]);
  });
});
