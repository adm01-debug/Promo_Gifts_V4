/**
 * SupplierPropertyMappingsCard — regras de mapeamento por fornecedor (somente leitura).
 * Hooks trocados por respostas fixas; o seletor e a tabela são os reais.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  suppliers: {} as unknown,
  mappings: {} as unknown,
  asked: [] as Array<string | null>,
}));

vi.mock('@/hooks/products/useSupplierPropertyMappings', () => ({
  useMappingSuppliers: () => h.suppliers,
  useSupplierPropertyMappings: (code: string | null) => {
    h.asked.push(code);
    return h.mappings;
  },
}));

import {
  SupplierMappingsTable,
  SupplierPropertyMappingsCard,
} from '../SupplierPropertyMappingsCard';

const q = (over: Record<string, unknown>) => ({
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  ...over,
});

beforeEach(() => {
  h.asked = [];
  h.suppliers = q({ data: [{ code: 'spot', label: 'SPOT / Stricker' }] });
  h.mappings = q({});
});

describe('SupplierPropertyMappingsCard', () => {
  it('começa recolhido e não consulta regras antes de abrir', () => {
    render(<SupplierPropertyMappingsCard />);
    expect(screen.queryByLabelText('Fornecedor')).not.toBeInTheDocument();
    expect(h.asked.every((c) => c === null)).toBe(true);
  });

  it('aberto: mostra o seletor de fornecedor e ainda não consulta regras sem escolha', () => {
    render(<SupplierPropertyMappingsCard />);
    fireEvent.click(screen.getByRole('button', { name: /Regras de mapeamento por fornecedor/ }));
    expect(screen.getByLabelText('Fornecedor')).toBeInTheDocument();
    expect(h.asked.at(-1)).toBeNull();
  });

  it('tabela: padrão, propriedade, categoria, prioridade e selo térmico só nas térmicas', () => {
    render(
      <SupplierMappingsTable
        rows={[
          {
            id: '1',
            raw_pattern: '%bebidas frias/quentes (horas)%',
            property_code: 'THERMAL_COLD_HOT_HOURS',
            property_name: 'Apropriado para bebidas frias/quentes (horas)',
            category: 'thermal',
            priority: 100,
            is_thermal: true,
          },
          {
            id: '2',
            raw_pattern: '%inox%',
            property_code: 'MAT_INOX',
            property_name: 'Inox',
            category: 'material',
            priority: 10,
            is_thermal: false,
          },
        ]}
      />,
    );
    expect(screen.getByText('%bebidas frias/quentes (horas)%')).toBeInTheDocument();
    expect(screen.getByText('Inox')).toBeInTheDocument();
    expect(screen.getAllByText('térmica')).toHaveLength(1);
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('erro na lista de fornecedores mostra Tentar de novo', () => {
    const refetch = vi.fn();
    h.suppliers = q({ isError: true, error: new Error('rls'), refetch });
    render(<SupplierPropertyMappingsCard />);
    fireEvent.click(screen.getByRole('button', { name: /Regras de mapeamento por fornecedor/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('rls');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('nenhum fornecedor com regras mostra estado vazio', () => {
    h.suppliers = q({ data: [] });
    render(<SupplierPropertyMappingsCard />);
    fireEvent.click(screen.getByRole('button', { name: /Regras de mapeamento por fornecedor/ }));
    expect(screen.getByText('Nenhum fornecedor com regras ativas.')).toBeInTheDocument();
  });
});
