import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { groupProperties, ProductPropertiesChips } from '../ProductPropertiesChips';
import type { ProductProperty } from '@/hooks/products/useProductProperties';

const hook = vi.hoisted(() => ({
  state: { data: undefined as unknown, isLoading: false, isError: false },
}));
vi.mock('@/hooks/products/useProductProperties', () => ({
  useProductProperties: () => hook.state,
}));

const prop = (over: Partial<ProductProperty>): ProductProperty => ({
  code: 'c',
  name: 'Nome',
  category: 'feature',
  value: null,
  iconCode: null,
  isThermal: false,
  ...over,
});

beforeEach(() => {
  hook.state = { data: undefined, isLoading: false, isError: false };
});

describe('groupProperties', () => {
  it('agrupa por categoria, com rótulo e fallback "Outras"', () => {
    const g = groupProperties([
      prop({ code: 'a', category: 'feature' }),
      prop({ code: 'b', category: 'MATERIAL' }),
      prop({ code: 'c', category: null }),
      prop({ code: 'd', category: 'feature' }),
    ]);
    expect(g.map((x) => x.label)).toEqual([
      'Funcionalidades',
      'Material',
      'Outras características',
    ]);
    expect(g[0].chips).toHaveLength(2);
  });

  it('só mostra valor legível (ignora true e JSON de swatch) e remove códigos repetidos', () => {
    const g = groupProperties([
      prop({ code: 'a', name: 'Material', value: 'Aço Inoxidável' }),
      prop({ code: 'b', name: 'Bluetooth', value: 'true' }),
      prop({ code: 'c', name: 'Cor', value: '[{"nome":"PRETO"}]' }),
      prop({ code: 'a', name: 'Material', value: 'Outro' }),
    ]);
    expect(g[0].chips.map((c) => c.label)).toEqual([
      'Material: Aço Inoxidável',
      'Bluetooth',
      'Cor',
    ]);
  });
});

describe('ProductPropertiesChips', () => {
  it('mostra skeleton ao carregar', () => {
    hook.state.isLoading = true;
    render(<ProductPropertiesChips productId="p1" />);
    expect(screen.getByTestId('product-properties-loading')).toBeTruthy();
  });

  it('oculta o bloco quando vazio ou com erro', () => {
    hook.state.data = [];
    const { container, rerender } = render(<ProductPropertiesChips productId="p1" />);
    expect(container.firstChild).toBeNull();
    hook.state = { data: undefined, isLoading: false, isError: true };
    rerender(<ProductPropertiesChips productId="p1" />);
    expect(container.firstChild).toBeNull();
  });

  it('renderiza chips, categoria e selo Térmico', () => {
    hook.state.data = [
      prop({
        code: 't',
        name: 'Mantém gelado',
        category: 'thermal',
        isThermal: true,
        iconCode: 'snowflake',
      }),
      prop({ code: 'f', name: 'Bluetooth', category: 'feature', iconCode: 'bluetooth' }),
    ];
    render(<ProductPropertiesChips productId="p1" />);
    expect(screen.getByText('Características')).toBeTruthy();
    expect(screen.getByText('Térmicos')).toBeTruthy();
    expect(screen.getByText('Mantém gelado')).toBeTruthy();
    expect(screen.getByText('Térmico')).toBeTruthy();
    expect(screen.getByText('Bluetooth')).toBeTruthy();
  });
});
