import { render, screen } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { CatalogQuality } from '@/hooks/products/useCatalogQuality';

const mockQuality = vi.fn();
vi.mock('@/hooks/products/useCatalogQuality', () => ({
  useCatalogQuality: () => mockQuality(),
}));

// O painel passou a montar o ProductPropertiesGapPanel, que usa React Query.
// Aqui interessa só a qualidade do cadastro; o filho tem teste próprio.
vi.mock('../ProductPropertiesGapPanel', () => ({
  ProductPropertiesGapPanel: () => null,
}));

// Mesma razão do mock acima: o preenchimento em lote usa React Query.
// Cobertura própria em CatalogAttributeBackfill.test.tsx.
vi.mock('../CatalogAttributeBackfill', () => ({
  CatalogAttributeBackfill: () => null,
}));

vi.mock('../CatalogGapsPanel', () => ({
  CatalogGapsPanel: () => null,
}));

import { CatalogQualityPanel } from '../CatalogQualityPanel';

/** Payload real de fn_products_quality_dashboard() em 2026-12-06 (doufsxqlfjyuvxuezpln). */
const real: CatalogQuality = {
  totais: { total: 8481, ativos: 8047, inativos: 434, is_deleted: 0 },
  cobertura_pct: {
    ncm: 99.1,
    slug: 100.0,
    image: 93.3,
    weight: 90.4,
    ai_desc: 85.5,
    ipi_rate: 98.3,
    dimensions: 74.0,
    description: 97.1,
  },
  estoque: { com: 6290, ruptura: 1757, avg_qty: 17264 },
  ai_queue: { done: 7221, pending: 789, error: 0 },
  nome_grade: { A: 8460, B: 21, C: 0 },
  seo: { sem_meta: 0, sem_slug: 0 },
  por_fornecedor: [
    { supplier: 'XBZ Brindes', total: 4853, ativos: 4468 },
    { supplier: 'Só Marcas', total: 1438, ativos: 1437 },
    { supplier: '88 Brindes', total: 21, ativos: 0 },
  ],
  snapshot_at: '2026-12-06T03:29:48.479621+00:00',
};

beforeEach(() => {
  mockQuality.mockReset();
});

describe('CatalogQualityPanel', () => {
  it('mostra os totais do cadastro', () => {
    mockQuality.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getByText('8.481')).toBeInTheDocument();
    expect(screen.getByText('8.047 ativos · 434 inativos')).toBeInTheDocument();
  });

  it('lista a cobertura de cada campo, do pior para o melhor', () => {
    mockQuality.mockReturnValue({ data: real, isLoading: false, isError: false });
    const { container } = render(<CatalogQualityPanel />);
    const ordem = Array.from(container.querySelectorAll('[data-testid^="coverage-"]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(ordem[0]).toBe('coverage-dimensions');
    expect(ordem[ordem.length - 1]).toBe('coverage-slug');
    expect(screen.getByTestId('coverage-dimensions')).toHaveTextContent('Dimensões');
    expect(screen.getByTestId('coverage-dimensions')).toHaveTextContent('74.0%');
  });

  it('conta como lacuna apenas os campos abaixo de 80%', () => {
    mockQuality.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getByText('Campos abaixo de 80%')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Dimensões', { selector: 'p' })).toBeInTheDocument();
  });

  it('mostra a fila de IA e a nota de nome', () => {
    mockQuality.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getByText('789')).toBeInTheDocument();
    expect(screen.getByText('7.221 concluídos · 0 com erro')).toBeInTheDocument();
    expect(screen.getByTestId('nome-grade-A')).toHaveTextContent('A: 8.460');
  });

  it('lista os fornecedores com ativos sobre total', () => {
    mockQuality.mockReturnValue({ data: real, isLoading: false, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getAllByTestId('supplier-row')).toHaveLength(3);
    expect(screen.getByText('4.468 ativos de 4.853')).toBeInTheDocument();
    expect(screen.getByText('0 ativos de 21')).toBeInTheDocument();
  });

  it('mostra carregando', () => {
    mockQuality.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getByTestId('catalog-quality-loading')).toBeInTheDocument();
  });

  it('mostra erro sem virar tela vazia', () => {
    mockQuality.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<CatalogQualityPanel />);
    expect(screen.getByTestId('catalog-quality-error')).toBeInTheDocument();
  });

  it('mostra vazio quando o payload nao tem as secoes minimas', () => {
    mockQuality.mockReturnValue({ data: null, isLoading: false, isError: false });
    render(<CatalogQualityPanel />);
    expect(screen.getByTestId('catalog-quality-empty')).toBeInTheDocument();
  });
});
