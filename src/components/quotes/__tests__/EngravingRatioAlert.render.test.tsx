/** E745 — o aviso aparece no item (resumo e editor) e não impede salvar. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { QuoteBuilderSummaryColumn } from '../QuoteBuilderSummaryColumn';
import { QuoteItemsList } from '../QuoteItemsList';

// O aviso de estoque (E746) consulta o banco; tem teste próprio.
vi.mock('@/components/quotes/QuoteItemStockWarning', () => ({ QuoteItemStockWarning: () => null }));

const AVISO = 'A gravação passa de 50% do valor deste item. Confira antes de enviar.';

const item = (nome: string, gravacao: number): QuoteItem =>
  ({
    product_id: nome,
    product_name: nome,
    product_sku: nome,
    quantity: 10,
    unit_price: 100,
    personalizations: [{ technique_name: 'Laser', total_cost: gravacao }],
  }) as QuoteItem;

const brl = (v: number) => `R$ ${v.toFixed(2)}`;
const nada = () => {};

const lista = (items: QuoteItem[]) => (
  <QuoteItemsList
    items={items}
    onUpdateQuantity={nada}
    onUpdatePrice={nada}
    onRemove={nada}
    formatCurrency={brl}
  />
);

const resumo = (items: QuoteItem[], onSave = vi.fn()) => (
  <QueryClientProvider client={new QueryClient()}>
    <QuoteBuilderSummaryColumn
      items={items}
      activeItemIndex={null}
      setActiveItemIndex={nada}
      removeItem={nada}
      discountType="percent"
      setDiscountType={nada}
      discountValue={0}
      setDiscountValue={nada}
      discountAmount={0}
      total={1600}
      isFormValid
      isDraftValid
      validationErrors={[]}
      quotesLoading={false}
      isEditMode={false}
      formatCurrency={brl}
      calculateItemPersonalizationTotal={(i) =>
        (i.personalizations ?? []).reduce((s, p) => s + (p.total_cost ?? 0), 0)
      }
      calculateItemTotal={() => 0}
      onSave={onSave}
    />
  </QueryClientProvider>
);

describe('aviso de gravação acima de 50% (E745)', () => {
  it('editor do item: acima mostra o aviso, abaixo não mostra', () => {
    const { rerender } = render(lista([item('acima', 600)]));
    expect(screen.getByRole('status')).toHaveTextContent(AVISO);
    rerender(lista([item('abaixo', 300)]));
    expect(screen.queryByTestId('quote-item-engraving-alert')).not.toBeInTheDocument();
  });

  it('recalcula quando o valor muda, sem duplicar', () => {
    const { rerender } = render(lista([item('a', 600)]));
    rerender(lista([item('a', 300)]));
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument();
    rerender(lista([item('a', 600)]));
    expect(screen.getAllByTestId('quote-item-engraving-alert')).toHaveLength(1);
  });

  it('resumo: aviso só no item acima, inclusive com o item recolhido', async () => {
    render(resumo([item('acima', 600), item('abaixo', 300)]));
    const acima = screen.getByTestId('quote-summary-item-0');
    const abaixo = screen.getByTestId('quote-summary-item-1');
    expect(within(acima).getByText(AVISO)).toBeInTheDocument();
    expect(within(abaixo).queryByText(AVISO)).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('quote-summary-toggle-0'));
    expect(within(acima).getByText(AVISO)).toBeInTheDocument();
  });

  it('resumo: salvar rascunho funciona com o aviso visível, sem confirmação extra', async () => {
    const onSave = vi.fn();
    render(resumo([item('acima', 600)], onSave));
    expect(screen.getByText(AVISO)).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('quote-save-draft'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toBe('draft');
  });
});
