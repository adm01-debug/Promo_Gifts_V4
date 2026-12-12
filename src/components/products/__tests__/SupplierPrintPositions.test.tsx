import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const hook = vi.fn();
vi.mock('@/hooks/products/useProductPrintPositions', () => ({
  useProductPrintPositions: (...a: unknown[]) => hook(...a),
}));

import { SupplierPrintPositions } from '../SupplierPrintPositions';

describe('SupplierPrintPositions', () => {
  it('não renderiza nada quando não há posições', () => {
    hook.mockReturnValue({ data: [], isLoading: false });
    const { container } = render(<SupplierPrintPositions productId="p1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra skeleton enquanto carrega', () => {
    hook.mockReturnValue({ data: undefined, isLoading: true });
    const { container } = render(<SupplierPrintPositions productId="p1" />);
    expect(container.firstChild).not.toBeNull();
    expect(screen.queryByText('Posições segundo o fornecedor')).toBeNull();
  });

  it('lista o título e a contagem quando há posições', () => {
    hook.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: 'a',
          rotulo: 'Bolsa - Frente',
          areaLabel: '90 x 90',
          tecnicas: [{ nome: 'Transfer', maxCores: null }],
        },
      ],
    });
    render(<SupplierPrintPositions productId="p1" />);
    expect(screen.getByText('Posições segundo o fornecedor')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });
});
