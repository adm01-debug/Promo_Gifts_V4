import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const useMultiplier = vi.fn();
vi.mock('@/hooks/products/useVariantSaleMultiplier', () => ({
  useVariantSaleMultiplier: (...args: unknown[]) => useMultiplier(...args),
}));

import { MinQuantityInfo } from '../MinQuantityInfo';

function renderInfo() {
  render(<MinQuantityInfo product={{ variations: [] }} variant={null} min={10} />);
}

describe('MinQuantityInfo', () => {
  it('mostra o múltiplo ao lado do mínimo quando > 1', () => {
    useMultiplier.mockReturnValue(6);
    renderInfo();
    expect(screen.getByText('Mín. 10')).toBeInTheDocument();
    expect(screen.getByText(/Múltiplo: 6 un/)).toBeInTheDocument();
  });

  it('não mostra o múltiplo quando não há (null)', () => {
    useMultiplier.mockReturnValue(null);
    renderInfo();
    expect(screen.getByText('Mín. 10')).toBeInTheDocument();
    expect(screen.queryByText(/Múltiplo/)).toBeNull();
  });
});
