/**
 * Kit Maker — medida estimada nunca vira medida de catálogo.
 *
 * `getItemAttributes` (ItemCard.tsx) só exibe "L × A × P cm" quando as três
 * medidas vieram do catálogo. Item sem medida recebe `estimateDefaultDimensions`
 * com `dimensionsKnown: false` (useKitBuilderTransformers.ts:138) — exibir esse
 * número em centímetros faz o vendedor acreditar no volume errado, e ao mesmo
 * tempo o e2e/kit-builder.spec.ts precisa achar justamente os itens medidos.
 * Por isso o card marca `data-dimensions-known` em vez de depender do texto.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { ItemCard } from '../ItemCard';
import type { KitItem } from '@/lib/kit-builder';

function makeItem(overrides: Partial<KitItem> = {}): KitItem {
  return {
    id: 'p1',
    name: 'Caneca de teste',
    sku: 'SKU-1',
    imageUrl: null,
    price: 10,
    width: 8,
    height: 10,
    depth: 12,
    volume: 960,
    quantity: 1,
    isOptional: false,
    isReplaceable: false,
    allowsPersonalization: false,
    ...overrides,
  };
}

function renderCard(item: KitItem, view?: 'grid' | 'list') {
  render(
    <ItemCard
      item={{ ...item, compatibility: null }}
      isSelected={false}
      boxSelected={false}
      onAdd={() => {}}
      onRemove={() => {}}
      view={view}
    />,
  );
  return screen.getByTestId('item-option');
}

describe('ItemCard — medida de catálogo vs estimativa', () => {
  it('item medido mostra "L × A × P cm" e marca dimensions-known=true', () => {
    const card = renderCard(makeItem());

    expect(card.textContent).toContain('8 × 10 × 12 cm');
    expect(card).toHaveAttribute('data-dimensions-known', 'true');
  });

  it('medida estimada não é exibida como centímetros e marca dimensions-known=false', () => {
    const card = renderCard(makeItem({ width: 10, height: 10, depth: 10, dimensionsKnown: false }));

    expect(card.textContent).not.toMatch(/\d+(?:\.\d+)? × \d+(?:\.\d+)? × \d+(?:\.\d+)? cm/);
    expect(card.textContent).toContain('Medidas a confirmar');
    expect(card).toHaveAttribute('data-dimensions-known', 'false');
  });

  it('item sem nenhuma das três medidas também é marcado como desconhecido (visão lista)', () => {
    const card = renderCard(makeItem({ width: 0, height: 0, depth: 0 }), 'list');

    expect(card.textContent).not.toMatch(/\d+(?:\.\d+)? × \d+(?:\.\d+)? × \d+(?:\.\d+)? cm/);
    expect(card).toHaveAttribute('data-dimensions-known', 'false');
  });
});
