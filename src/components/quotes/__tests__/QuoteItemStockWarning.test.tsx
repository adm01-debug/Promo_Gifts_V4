/**
 * E746 — o vendedor vê o aviso de produto acabando no item do orçamento,
 * com o saldo lido do banco e a mesma regra do catálogo.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { QuoteItemStockWarning } from '../QuoteItemStockWarning';
import { QuoteItemsList } from '../QuoteItemsList';
import { QuoteBuilderProductSearch } from '../QuoteBuilderProductSearch';

const dbInvoke = vi.fn();
vi.mock('@/lib/db/postgrest', () => ({ dbInvoke: (...a: unknown[]) => dbInvoke(...a) }));

interface Row {
  id: string;
  stock_quantity: number | null;
  color_name?: string | null;
  size_code?: string | null;
}

function banco(variants: Row[], productStock: number | null = null) {
  dbInvoke.mockImplementation(({ table }: { table: string }) => {
    if (table === 'product_variants') return Promise.resolve({ records: variants });
    if (table === 'products')
      return Promise.resolve({ records: [{ stock_quantity: productStock }] });
    return Promise.resolve({ records: [] });
  });
}

function renderComBanco(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return client;
}

const item = { product_id: 'p1', product_variant_id: 'v1' };
const aviso = () => screen.queryByTestId('quote-item-stock-warning');
const consultaTerminou = (client: QueryClient) =>
  waitFor(() => {
    expect(dbInvoke).toHaveBeenCalled();
    expect(client.isFetching()).toBe(0);
  });

describe('QuoteItemStockWarning', () => {
  beforeEach(() => {
    dbInvoke.mockReset();
  });

  it.each([
    [1, 'Estoque baixo · 1 un.'],
    [9, 'Estoque baixo · 9 un.'],
    [0, 'Estoque zerado'],
    [-3, 'Estoque zerado'],
  ])('saldo %i mostra "%s"', async (saldo, texto) => {
    banco([{ id: 'v1', stock_quantity: saldo }]);
    renderComBanco(<QuoteItemStockWarning item={item} />);
    expect((await screen.findByTestId('quote-item-stock-warning')).textContent).toBe(texto);
  });

  it.each([10, 11, 5000])('saldo %i (no limite ou acima) não avisa', async (saldo) => {
    banco([{ id: 'v1', stock_quantity: saldo }]);
    await consultaTerminou(renderComBanco(<QuoteItemStockWarning item={item} />));
    expect(aviso()).toBeNull();
  });

  it('saldo abaixo do mínimo de venda segue o catálogo (zerado, com a quantidade)', async () => {
    banco([{ id: 'v1', stock_quantity: 30 }]);
    renderComBanco(<QuoteItemStockWarning item={{ ...item, min_quantity: 50 }} />);
    expect((await screen.findByTestId('quote-item-stock-warning')).textContent).toBe(
      'Estoque zerado · 30 un.',
    );
  });

  it('usa o saldo da variação do item, não o de outra cor', async () => {
    banco([
      { id: 'v0', stock_quantity: 2 },
      { id: 'v1', stock_quantity: 7 },
    ]);
    renderComBanco(<QuoteItemStockWarning item={item} />);
    expect((await screen.findByTestId('quote-item-stock-warning')).textContent).toContain('7 un.');
  });

  it('item sem id de variação: casa pela cor e tamanho quando há uma só', async () => {
    banco([
      { id: 'a', stock_quantity: 3, color_name: 'Azul', size_code: 'P' },
      { id: 'b', stock_quantity: 4, color_name: 'Azul', size_code: 'G' },
    ]);
    renderComBanco(
      <QuoteItemStockWarning item={{ product_id: 'p1', color_name: 'Azul', size_code: 'G' }} />,
    );
    expect((await screen.findByTestId('quote-item-stock-warning')).textContent).toContain('4 un.');
  });

  it.each([
    ['variação sem saldo registrado', [{ id: 'v1', stock_quantity: null }], item],
    ['variação que não existe mais', [{ id: 'v9', stock_quantity: 1 }], item],
    [
      'item sem cor em produto com várias',
      [
        { id: 'a', stock_quantity: 1 },
        { id: 'b', stock_quantity: 2 },
      ],
      { product_id: 'p1' },
    ],
  ])('%s: não inventa número', async (_caso, rows, alvo) => {
    banco(rows);
    await consultaTerminou(renderComBanco(<QuoteItemStockWarning item={alvo} />));
    expect(aviso()).toBeNull();
  });

  it('produto sem variação usa o saldo do próprio produto', async () => {
    banco([], 5);
    renderComBanco(<QuoteItemStockWarning item={{ product_id: 'p1' }} />);
    expect((await screen.findByTestId('quote-item-stock-warning')).textContent).toBe(
      'Estoque baixo · 5 un.',
    );
  });

  it('consulta com erro deixa a tela sem aviso', async () => {
    dbInvoke.mockRejectedValue(new Error('falhou'));
    await consultaTerminou(renderComBanco(<QuoteItemStockWarning item={item} />));
    expect(aviso()).toBeNull();
  });

  it('o item montado no orçamento mostra o aviso, um por item', async () => {
    banco([{ id: 'v1', stock_quantity: 6 }]);
    const linha = {
      product_id: 'p1',
      product_variant_id: 'v1',
      product_name: 'Caneca',
      quantity: 1,
      unit_price: 10,
    };
    renderComBanco(
      <QuoteItemsList
        items={[linha, linha]}
        onUpdateQuantity={vi.fn()}
        onUpdatePrice={vi.fn()}
        onRemove={vi.fn()}
        formatCurrency={(v) => String(v)}
      />,
    );
    const avisos = await screen.findAllByTestId('quote-item-stock-warning');
    expect(avisos.map((a) => a.textContent)).toEqual([
      'Estoque baixo · 6 un.',
      'Estoque baixo · 6 un.',
    ]);
  });

  it('a busca do orçamento usa o mesmo limite do catálogo', () => {
    const base = { sku: 'S', price: 1, images: [] };
    renderComBanco(
      <QuoteBuilderProductSearch
        open
        onOpenChange={vi.fn()}
        productSearch=""
        setProductSearch={vi.fn()}
        filteredProducts={[
          { ...base, id: 'baixo', name: 'Baixo', totalStock: 9 },
          { ...base, id: 'folga', name: 'Folga', totalStock: 10 },
        ]}
        selectedProductForColor={null}
        setSelectedProductForColor={vi.fn()}
        onProductClick={vi.fn()}
        onAddWithColor={vi.fn()}
        formatCurrency={(v) => String(v)}
      />,
    );
    expect(screen.getByTestId('product-search-option-baixo').innerHTML).toContain('text-warning');
    expect(screen.getByTestId('product-search-option-folga').innerHTML).not.toContain(
      'text-warning',
    );
  });
});
