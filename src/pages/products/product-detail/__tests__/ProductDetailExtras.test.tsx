import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  props: { isLoading: false, isError: false, data: undefined as unknown },
  faqs: { isLoading: false, isError: false, data: undefined as unknown },
}));

vi.mock('@/hooks/products/useProductProperties', () => ({
  useProductProperties: () => mocks.props,
}));
vi.mock('@/hooks/products/useProductFaqs', () => ({
  useProductFaqs: () => mocks.faqs,
}));
// O bloco de informacoes de catalogo usa react-query (useQuery) e este teste
// renderiza sem QueryClientProvider; aqui so interessam caracteristicas e FAQ.
// Cobertura propria em src/hooks/products/__tests__/useProductCatalogInfo.test.tsx.
vi.mock('@/components/products/ProductCatalogInfoBlock', () => ({
  ProductCatalogInfoBlock: () => null,
}));
// Modo de uso também usa react-query; cobertura própria em __tests__/ProductUsageSection.test.tsx.
vi.mock('../ProductUsageSection', () => ({ ProductUsageSection: () => null }));
vi.mock('../NotebookSpecsSection', () => ({ NotebookSpecsSection: () => null }));

const { ProductDetailExtras } = await import('../ProductDetailExtras');

beforeEach(() => {
  mocks.props = { isLoading: false, isError: false, data: [] };
  mocks.faqs = { isLoading: false, isError: false, data: [] };
});

describe('ProductDetailExtras', () => {
  it('não renderiza nenhuma seção quando não há dado', () => {
    render(<ProductDetailExtras productId="p1" categoryId={null} />);
    expect(screen.queryByTestId('product-properties')).toBeNull();
    expect(screen.queryByTestId('product-faq')).toBeNull();
  });

  it('mostra skeleton enquanto carrega', () => {
    mocks.props = { isLoading: true, isError: false, data: undefined };
    mocks.faqs = { isLoading: true, isError: false, data: undefined };
    render(<ProductDetailExtras productId="p1" categoryId={null} />);
    expect(screen.getByTestId('product-properties-loading')).toBeTruthy();
    expect(screen.getByTestId('product-faq-loading')).toBeTruthy();
  });

  it('esconde as seções em erro (falha discreta)', () => {
    mocks.props = { isLoading: false, isError: true, data: undefined };
    mocks.faqs = { isLoading: false, isError: true, data: undefined };
    render(<ProductDetailExtras productId="p1" categoryId={null} />);
    expect(screen.queryByTestId('product-properties')).toBeNull();
    expect(screen.queryByTestId('product-faq')).toBeNull();
  });

  it('mostra características e FAQ com o JSON-LD FAQPage', () => {
    mocks.props = {
      isLoading: false,
      isError: false,
      data: [
        {
          category: 'thermal',
          label: 'Térmico',
          items: [{ code: 'term', label: 'Parede dupla', isThermal: true }],
        },
      ],
    };
    mocks.faqs = {
      isLoading: false,
      isError: false,
      data: [{ id: 'f1', question: 'Qual o prazo?', answer: 'Dez dias.' }],
    };
    const { container } = render(<ProductDetailExtras productId="p1" categoryId="c1" />);
    expect(screen.getByText('Parede dupla')).toBeTruthy();
    expect(screen.getByText('Qual o prazo?')).toBeTruthy();
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(script?.textContent ?? '{}')['@type']).toBe('FAQPage');
  });
});
