import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { NotebookSpecRow } from '@/hooks/products/useNotebookSpecs';

const mockSpecs = vi.fn();
vi.mock('@/hooks/products/useNotebookSpecs', () => ({
  useNotebookSpecs: () => mockSpecs(),
}));

import {
  NotebookSpecsPanel,
  especificacaoIncompleta,
  resumirNotebookSpecs,
} from '../NotebookSpecsPanel';

/**
 * Linhas reais de `public.vw_product_notebook_complete` em 2026-12-07
 * (doufsxqlfjyuvxuezpln). `width_cm`/`height_cm` chegam como string porque
 * PostgREST serializa `numeric` assim.
 */
const completo: NotebookSpecRow = {
  product_id: 'af913363-120d-4866-aa81-12e10e6c2b04',
  product_name: 'Agenda A5, com argolas, em pele (58% reciclada)',
  sku: '66215',
  is_active: true,
  supplier_name: 'Spot | Stricker',
  format_name: 'A5',
  width_cm: '14.80',
  height_cm: '21.00',
  ruling_name: 'Pautado',
  weight_gsm: 70,
  weight_description: 'Padrão leve',
  paper_color_name: null,
  sheet_count: null,
  binding_name: 'Argolas / Fichário',
  binding_color_name: null,
  cover_type_name: null,
  cover_material_name: 'Pele / Couro Reciclado',
  cover_finish_name: null,
  is_eco_friendly: true,
  manually_reviewed: false,
  feature_names: ['Elástico'],
};

const incompleto: NotebookSpecRow = {
  product_id: '5f4483a9-5cf2-4ea7-b1b9-46666d930797',
  product_name: '5 blocos adesivados com 20 folhas em cartão',
  sku: '53421',
  is_active: true,
  supplier_name: 'Spot | Stricker',
  format_name: null,
  width_cm: null,
  height_cm: null,
  ruling_name: null,
  weight_gsm: null,
  weight_description: null,
  paper_color_name: null,
  sheet_count: 20,
  binding_name: null,
  binding_color_name: null,
  cover_type_name: null,
  cover_material_name: 'Cartão / Papelão',
  cover_finish_name: null,
  is_eco_friendly: false,
  manually_reviewed: false,
  feature_names: [],
};

beforeEach(() => mockSpecs.mockReset());

describe('resumirNotebookSpecs', () => {
  it('conta preenchimento campo a campo e marca o incompleto', () => {
    const resumo = resumirNotebookSpecs([completo, incompleto]);
    expect(resumo.total).toBe(2);
    expect(resumo.incompletos).toBe(1);
    expect(resumo.porCampo.find((c) => c.key === 'weight_gsm')?.preenchidos).toBe(1);
    expect(resumo.porCampo.find((c) => c.key === 'cover_material_name')?.preenchidos).toBe(2);
  });

  it('exige os 5 campos essenciais', () => {
    expect(especificacaoIncompleta(incompleto)).toBe(true);
    // O "completo" não tem cover_type_name nem paper_color_name, que não são essenciais.
    expect(especificacaoIncompleta(completo)).toBe(false);
  });
});

describe('NotebookSpecsPanel', () => {
  it('renderiza formato com medida e papel concatenado', () => {
    mockSpecs.mockReturnValue({
      rows: [completo, incompleto],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<NotebookSpecsPanel />);
    expect(screen.getByTestId('notebook-specs-total')).toHaveTextContent('2 cadernos');
    expect(screen.getByText('A5 (14.80×21.00 cm)')).toBeInTheDocument();
    expect(screen.getByText('70 g/m² · Pautado')).toBeInTheDocument();
    expect(screen.getByTestId('notebook-specs-toggle-incompletos')).toHaveTextContent(
      'só incompletos: 1',
    );
  });

  it('mostra erro com botão de nova tentativa', () => {
    mockSpecs.mockReturnValue({
      rows: [],
      isLoading: false,
      error: new Error('permission denied'),
      refetch: vi.fn(),
    });
    render(<NotebookSpecsPanel />);
    expect(screen.getByTestId('notebook-specs-retry')).toBeInTheDocument();
  });

  it('mostra vazio quando a view não devolve linha', () => {
    mockSpecs.mockReturnValue({ rows: [], isLoading: false, error: null, refetch: vi.fn() });
    render(<NotebookSpecsPanel />);
    expect(screen.getByTestId('notebook-specs-empty')).toBeInTheDocument();
  });
});
