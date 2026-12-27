/**
 * Prova a ação de cada tipo de sugestão no host do simulador. O cartão é
 * substituído por um stub que apenas dispara `onSuggestionClick`, para o
 * teste medir o efeito do handler, não a renderização (já coberta em
 * UpsellPlusPlus.test.tsx).
 */
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UpsellSuggestion } from '../upsell-engine';

const suggestionRef: { current: UpsellSuggestion | null } = { current: null };

vi.mock('@/hooks/simulation', () => ({
  useExternalPrintAreas: () => ({ data: [] }),
}));
vi.mock('@/hooks/simulation/useSimulatorPreferences', () => ({
  useSimulatorPreferences: () => ({ preferences: { showUpsellSuggestions: true } }),
}));
vi.mock('../UpsellPlusPlus', () => ({
  UpsellPlusPlus: ({
    onSuggestionClick,
  }: {
    onSuggestionClick?: (s: UpsellSuggestion) => void;
  }) => (
    <button type="button" onClick={() => onSuggestionClick?.(suggestionRef.current!)}>
      disparar
    </button>
  ),
}));

const { UpsellSection } = await import('../UpsellSection');

const product = { id: 'p1', name: 'Caneta', price: 10, category_name: 'Canetas' };

function setup(suggestion: UpsellSuggestion) {
  suggestionRef.current = suggestion;
  const onQuantityChange = vi.fn();
  const onAddEngraving = vi.fn();
  render(
    <UpsellSection
      product={product}
      engravings={[]}
      quantity={40}
      onQuantityChange={onQuantityChange}
      onAddEngraving={onAddEngraving}
    />,
  );
  return { onQuantityChange, onAddEngraving };
}

describe('UpsellSection — ação de cada sugestão', () => {
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('cartão complementary abre o catálogo filtrado pelo complemento, em nova aba', async () => {
    const { onQuantityChange, onAddEngraving } = setup({
      id: 'complementary-Canetas',
      type: 'complementary',
      title: 'Combine com Cadernos',
      description: 'desc',
      impact: 'Aumento do ticket médio',
      priority: 'low',
      targetSearch: 'Cadernos',
    });

    await userEvent.click(screen.getByRole('button', { name: 'disparar' }));

    expect(openSpy).toHaveBeenCalledWith(
      '/produtos?search=Cadernos',
      '_blank',
      'noopener,noreferrer',
    );
    expect(onQuantityChange).not.toHaveBeenCalled();
    expect(onAddEngraving).not.toHaveBeenCalled();
  });

  it('escapa o termo de busca na URL', async () => {
    setup({
      id: 'complementary-Blocos',
      type: 'complementary',
      title: 'Combine com Blocos de notas',
      description: 'desc',
      impact: 'Aumento do ticket médio',
      priority: 'low',
      targetSearch: 'Blocos de notas',
    });

    await userEvent.click(screen.getByRole('button', { name: 'disparar' }));

    expect(openSpy).toHaveBeenCalledWith(
      '/produtos?search=Blocos%20de%20notas',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('complementary sem targetSearch não abre aba nenhuma', async () => {
    setup({
      id: 'complementary-X',
      type: 'complementary',
      title: 'Combine com X',
      description: 'desc',
      impact: 'Aumento do ticket médio',
      priority: 'low',
    });

    await userEvent.click(screen.getByRole('button', { name: 'disparar' }));

    expect(openSpy).not.toHaveBeenCalled();
  });

  it('quantity_tier sobe a quantidade e não abre aba', async () => {
    const { onQuantityChange } = setup({
      id: 'qty-tier-50',
      type: 'quantity_tier',
      title: 'Aumente para 50 unidades',
      description: 'desc',
      impact: 'impacto',
      priority: 'high',
    });

    await userEvent.click(screen.getByRole('button', { name: 'disparar' }));

    expect(onQuantityChange).toHaveBeenCalledWith(50);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('add_position chama a adição de gravação e não abre aba', async () => {
    const { onAddEngraving } = setup({
      id: 'add-pos-VER',
      type: 'add_position',
      title: 'Adicione gravação no Verso',
      description: 'desc',
      impact: 'impacto',
      priority: 'medium',
    });

    await userEvent.click(screen.getByRole('button', { name: 'disparar' }));

    expect(onAddEngraving).toHaveBeenCalledTimes(1);
    expect(openSpy).not.toHaveBeenCalled();
  });
});
