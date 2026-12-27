import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BoxSelector } from '@/components/kit-builder/BoxSelector';
import { parseFilterNumber } from '@/components/kit-builder/DecimalFilterInput';
import type { BoxFilters, KitBox } from '@/lib/kit-builder';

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

function openFilters(filters: BoxFilters = {}) {
  const onFiltersChange = vi.fn();
  render(
    <BoxSelector
      boxes={[box]}
      selectedBox={null}
      isLoading={false}
      filters={filters}
      onFiltersChange={onFiltersChange}
      onSelect={vi.fn()}
      onClear={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /filtros avançados/i }));
  return onFiltersChange;
}

describe('filtros de medida e preço das caixas', () => {
  it('aceita vírgula', () => {
    const onFiltersChange = openFilters();
    const input = screen.getByLabelText('Largura máxima em centímetros');

    fireEvent.change(input, { target: { value: '12,5' } });

    expect(onFiltersChange).toHaveBeenCalledWith({ maxWidth: 12.5 });
    expect(input).toHaveValue('12,5');
  });

  it('liga o erro ao campo quando o texto não é número', () => {
    openFilters();
    const input = screen.getByLabelText('Preço máximo');

    fireEvent.change(input, { target: { value: 'dez' } });

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Use só números, com vírgula se precisar.');
  });

  it('liga a faixa invertida aos campos dela', () => {
    openFilters({ minPrice: 30, maxPrice: 10 });

    expect(screen.getByLabelText('Preço mínimo')).toHaveAccessibleDescription(
      /mínimo não pode ser maior/,
    );
    expect(screen.getByLabelText('Largura máxima em centímetros')).toHaveAttribute(
      'aria-invalid',
      'false',
    );
  });

  it('converte o texto do filtro em número', () => {
    expect(parseFilterNumber('7')).toBe(7);
    expect(parseFilterNumber('7,')).toBe(7);
    expect(parseFilterNumber('0')).toBeUndefined();
    expect(parseFilterNumber('  ')).toBeUndefined();
    expect(parseFilterNumber('-3')).toBeNull();
  });
});
