import { describe, expect, it } from 'vitest';
import { buildWhatsAppUrl } from '../QuoteActionHandlers';
import type { Quote, QuoteItem } from '@/hooks/quotes';

const catalog: QuoteItem = { product_id: 'p1', product_name: 'Caneta', quantity: 1, unit_price: 3 };
const pending: QuoteItem = {
  product_id: '',
  product_name: 'Caixa de teste',
  quantity: 5,
  unit_price: 0,
  sourced_item_id: 'si-1',
  price_status: 'a_confirmar',
};

const message = (total: number, items: QuoteItem[]) => {
  const quote: Quote = {
    status: 'draft',
    subtotal: total,
    discount_percent: 0,
    discount_amount: 0,
    total,
    items,
  };
  return (new URL(buildWhatsAppUrl(quote)).searchParams.get('text') ?? '').replace(/\s/g, ' ');
};

describe('mensagem de WhatsApp com item em confirmação', () => {
  it('avisa que o total não inclui o item', () => {
    expect(message(3, [catalog, pending])).toContain('R$ 3,00* (sem o item em confirmação)');
  });

  it('não manda total zerado', () => {
    const text = message(0, [pending]);
    expect(text).toContain('*valor em confirmação*');
    expect(text).not.toContain('R$ 0,00');
  });

  it('sem item em confirmação fica como antes', () => {
    expect(message(3, [catalog])).toContain('Valor Total: *R$ 3,00*');
    expect(message(3, [catalog])).not.toContain('confirmação');
  });
});
