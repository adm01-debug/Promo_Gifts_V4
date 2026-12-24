/**
 * A tabela de estoque é a única tela onde as notas operacionais de uma variação
 * existem (`public.stock_notes`). O diálogo e o hook já existiam, mas nenhuma
 * linha renderizava a ação — na prática o vendedor não tinha como registrar nem
 * ler a nota. Este teste guarda a integração: a linha oferece a ação e ela abre
 * o diálogo de notas daquela variação.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VariantStockTable } from '@/components/inventory/VariantStockTable';
import type { ProductStockSummary, VariantStock } from '@/types/stock';

vi.mock('@/hooks/stock/useRuptureAlerts', () => ({
  useRuptureAlerts: () => ({ alerts: [], byVariantId: new Map(), isLoading: false, error: null }),
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count, estimateSize }: { count: number; estimateSize?: () => number }) => {
    const sz = estimateSize?.() ?? 56;
    return {
      getVirtualItems: () =>
        Array.from({ length: count }, (_, i) => ({
          index: i,
          start: i * sz,
          end: (i + 1) * sz,
          size: sz,
          key: i,
          lane: 0,
        })),
      getTotalSize: () => count * sz,
      scrollToIndex: vi.fn(),
    };
  },
}));

vi.mock('@/utils/color-group-hex', () => ({
  COLOR_GROUP_HEX: {},
  resolveHighlightHex: () => '#000',
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  Link: (p: { children: React.ReactNode }) => p.children,
}));

vi.mock('@/components/products/QuickViewThumb', () => ({
  QuickViewThumb: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/products/QuickAddToQuote', () => ({
  QuickAddToQuote: () => <button type="button">Carrinho</button>,
}));

vi.mock('@/components/collections/AddToCollectionModal', () => ({
  AddToCollectionModal: () => null,
}));

vi.mock('@/components/inventory/VariantStockNotesDialog', () => ({
  VariantStockNotesDialog: ({
    open,
    variantId,
    variantLabel,
  }: {
    open: boolean;
    variantId: string;
    variantLabel: string;
  }) =>
    open ? (
      <div data-testid="stock-notes-dialog" data-variant={variantId} data-label={variantLabel}>
        Notas
      </div>
    ) : null,
}));

const variant = {
  id: 'v1',
  productId: 'p1',
  variantId: 'v1',
  variantSku: 'SKU-NOTA',
  colorName: 'Azul',
  colorHex: '#00f',
  currentStock: 10,
  minStock: 2,
  reservedStock: 0,
  inTransitStock: 0,
  availableStock: 10,
  status: 'in_stock',
  updatedAt: '2026-01-01',
} as VariantStock;

const product = {
  productId: 'p1',
  productName: 'Caneca Mega',
  productSku: 'CAN-001',
  categoryName: 'Canecas',
  supplierName: 'F1',
  overallStatus: 'in_stock',
  variantsInStock: 1,
  variantsLowStock: 0,
  variantsCritical: 0,
  variantsOutOfStock: 0,
  availableColors: [],
  totalVariants: 1,
  totalCurrentStock: 10,
  totalMinStock: 2,
  totalReservedStock: 0,
  totalInTransitStock: 0,
  totalAvailableStock: 10,
  variants: [variant],
} as ProductStockSummary;

describe('VariantStockTable — notas da variação', () => {
  beforeEach(() => window.localStorage.clear());

  it('a linha do estoque oferece a ação de notas da variação', () => {
    render(<VariantStockTable products={[product]} />);
    expect(screen.getByTestId('stock-row-notes')).toBeInTheDocument();
  });

  it('clicar abre o diálogo de notas daquela variação', async () => {
    render(<VariantStockTable products={[product]} />);
    expect(screen.queryByTestId('stock-notes-dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('stock-row-notes'));
    const dialog = screen.getByTestId('stock-notes-dialog');
    expect(dialog).toHaveAttribute('data-variant', 'v1');
    expect(dialog).toHaveAttribute('data-label', expect.stringContaining('SKU-NOTA'));
  });
});
