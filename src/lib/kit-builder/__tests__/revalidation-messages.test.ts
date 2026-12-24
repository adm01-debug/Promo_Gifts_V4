import { describe, expect, it } from 'vitest';
import { buildKitRevalidationMessages } from '../revalidation-messages';
import type { StockAlert } from '@/hooks/kit-builder/useKitStockValidation';

function alert(itemName: string, deficit: number): StockAlert {
  return {
    itemId: itemName,
    itemName,
    sku: `SKU-${itemName}`,
    required: 10,
    available: 10 - deficit,
    deficit,
  };
}

describe('buildKitRevalidationMessages', () => {
  it('não avisa quando nada mudou', () => {
    expect(
      buildKitRevalidationMessages({ price: { status: 'unchanged' }, stockAlerts: [] }),
    ).toEqual([]);
  });

  it('avisa preço alterado citando os produtos', () => {
    const [message] = buildKitRevalidationMessages({
      price: { status: 'changed', productNames: ['Caneca', 'Camiseta'] },
      stockAlerts: [],
    });

    expect(message.title).toBe('Preços mudaram no catálogo');
    expect(message.description).toContain('Caneca, Camiseta');
  });

  it('resume nomes quando há muitos produtos', () => {
    const [message] = buildKitRevalidationMessages({
      price: { status: 'changed', productNames: ['A', 'B', 'C', 'D', 'E'] },
      stockAlerts: [],
    });

    expect(message.description).toContain('A, B, C e mais 2');
  });

  it('avisa itens indisponíveis', () => {
    const [message] = buildKitRevalidationMessages({
      price: { status: 'unavailable' },
      stockAlerts: [],
    });

    expect(message.title).toBe('Itens deste kit não estão mais disponíveis');
  });

  it('lista só os itens com estoque insuficiente', () => {
    const messages = buildKitRevalidationMessages({
      price: { status: 'unchanged' },
      stockAlerts: [alert('Caneca', 4), alert('Camiseta', 0)],
    });

    expect(messages).toHaveLength(1);
    expect(messages[0].title).toBe('Estoque insuficiente para a quantidade do kit');
    expect(messages[0].description).toBe('Caneca');
  });

  it('avisa quando o estoque não pôde ser confirmado', () => {
    const [message] = buildKitRevalidationMessages({
      price: { status: 'unchanged' },
      stockAlerts: [],
      stockUnknown: true,
    });

    expect(message.title).toBe('Não foi possível confirmar o estoque');
  });
});
