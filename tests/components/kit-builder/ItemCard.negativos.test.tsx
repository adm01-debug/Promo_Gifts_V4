/** Cartão de item do kit: o que não cabe não entra, incerteza fica à vista e favoritar não adiciona. */
import { fireEvent, render, screen } from '../../test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ItemCard } from '@/components/kit-builder/ItemCard';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import type { CompatibilityResult, KitItem } from '@/lib/kit-builder';

const base: KitItem = {
  id: 'item-1',
  name: 'Caderno',
  sku: 'CE-001',
  imageUrl: null,
  price: 30,
  quantity: 1,
  width: 10,
  height: 5,
  depth: 2,
  volume: 100,
};
const naoCabe: CompatibilityResult = { fits: false, confidence: 'verified', reason: 'grande' };

function montar(
  compatibility: CompatibilityResult | null,
  view: 'grid' | 'list',
  extra: Partial<KitItem> = {},
) {
  const onAdd = vi.fn();
  render(
    <TooltipProvider>
      <ItemCard
        item={{ ...base, ...extra, compatibility }}
        isSelected={false}
        boxSelected
        view={view}
        onAdd={onAdd}
        onRemove={vi.fn()}
      />
    </TooltipProvider>,
  );
  return onAdd;
}

describe.each(['grid', 'list'] as const)('ItemCard (%s) — casos negativos', (view) => {
  beforeEach(() => {
    localStorage.clear();
    useFavoritesStore.setState({
      favorites: [],
      favoriteIds: new Set(),
      favoriteCount: 0,
      isLoaded: true,
    });
  });

  it('item que não cabe não entra nem pelo botão nem pelo cartão', () => {
    const onAdd = montar(naoCabe, view);
    expect(screen.getByText('NÃO CABE')).toBeInTheDocument();
    const botao = screen.getByRole('button', { name: /^adicionar$/i });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    fireEvent.click(screen.getByTestId('item-option'));
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('sem medida confirmada diz PENDENTE e não exibe medida inventada', () => {
    montar({ fits: true, confidence: 'unknown' }, view, { dimensionsKnown: false });
    expect(screen.getByText('PENDENTE')).toBeInTheDocument();
    expect(screen.queryByText('COMPATÍVEL')).not.toBeInTheDocument();
    expect(screen.getByText(/medidas a confirmar/i)).toBeInTheDocument();
    expect(screen.queryByText(/10 × 5 × 2/)).not.toBeInTheDocument();
  });

  it('favoritar não adiciona o item ao kit', () => {
    const onAdd = montar(null, view);
    fireEvent.click(screen.getByRole('button', { name: /favoritar caderno/i }));
    expect(useFavoritesStore.getState().isFavorite('item-1')).toBe(true);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
