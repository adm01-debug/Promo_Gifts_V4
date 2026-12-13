/**
 * Anexo A, linha 15 (kit-maker): produto com `has_colors`/`has_sizes` e sem
 * lista de variantes permitidas ficava sem seletor. Em producao 3.545 de 3.552
 * linhas de `product_kit_components` tem `component_product_id` nulo, entao a
 * restricao praticamente nao existe e o vendedor nunca escolhia cor no kit.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const dbInvoke = vi.fn();
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: (...args: unknown[]) => dbInvoke(...args) }));

import { VariantSelector } from '../VariantSelector';

const wrap = (node: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
};

const variant = (id: string, color: string) => ({
  id,
  color_name: color,
  color_hex: '#000000',
  color_code: null,
  sku: `SKU-${id}`,
  selected_thumbnail: null,
  size_code: null,
});

describe('VariantSelector - variantes do produto sem lista permitida', () => {
  beforeEach(() => {
    dbInvoke.mockReset();
  });

  it('consulta as variantes ativas do produto quando a composicao nao restringe', async () => {
    dbInvoke.mockResolvedValue({ records: [variant('v1', 'Azul')], count: 1 });

    wrap(
      <VariantSelector
        itemId="p1:base"
        productId="p1"
        itemName="Caneca"
        onSelectVariant={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button')).toBeTruthy());

    expect(dbInvoke).toHaveBeenCalledWith(
      expect.objectContaining({
        table: 'product_variants',
        filters: { product_id: 'p1', is_active: true },
      }),
    );
  });

  it('a lista permitida tem prioridade sobre as variantes do produto', async () => {
    dbInvoke.mockResolvedValue({ records: [variant('v9', 'Verde')], count: 1 });

    wrap(
      <VariantSelector
        itemId="p1:base"
        productId="p1"
        itemName="Caneca"
        allowedVariantIds={['v9']}
        onSelectVariant={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button')).toBeTruthy());

    expect(dbInvoke).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { id: ['v9'], is_active: true } }),
    );
  });

  it('produto sem variante ativa nao mostra botao de troca', async () => {
    dbInvoke.mockResolvedValue({ records: [], count: 0 });

    const { container } = wrap(
      <VariantSelector
        itemId="p2:base"
        productId="p2"
        itemName="Squeeze"
        onSelectVariant={vi.fn()}
      />,
    );

    await waitFor(() => expect(dbInvoke).toHaveBeenCalled());
    expect(container.querySelector('button')).toBeNull();
  });

  it('sem lista e sem produto nao consulta o catalogo', () => {
    const { container } = wrap(
      <VariantSelector itemId="p3:base" itemName="Sacola" onSelectVariant={vi.fn()} />,
    );

    expect(dbInvoke).not.toHaveBeenCalled();
    expect(container.querySelector('button')).toBeNull();
  });
});
