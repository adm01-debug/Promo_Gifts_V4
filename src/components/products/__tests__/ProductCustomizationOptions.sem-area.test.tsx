import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProductCustomizationOptions } from '../ProductCustomizationOptions';

vi.mock('@/hooks/products/useProductCustomizationOptions', () => ({
  useProductCustomizationOptions: () => ({
    data: { locations: [] },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

describe('produto sem área de gravação', () => {
  it('avisa e não impede de seguir', () => {
    render(<ProductCustomizationOptions productId="p1" />);
    expect(screen.getByRole('status')).toHaveTextContent('Sem área de gravação cadastrada');
    expect(screen.getByRole('status')).toHaveTextContent('seguir sem gravação');
  });
});
