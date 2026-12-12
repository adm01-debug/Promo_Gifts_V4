import type { KitPriceValidationResult } from '@/hooks/kit-builder/useKitPriceValidation';
import type { StockAlert } from '@/hooks/kit-builder/useKitStockValidation';

export interface KitRevalidationMessage {
  title: string;
  description?: string;
  /** Chave estável para não repetir o mesmo aviso duas vezes. */
  key: string;
}

const MAX_NAMES = 3;

function nameList(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length <= MAX_NAMES) return unique.join(', ');
  return `${unique.slice(0, MAX_NAMES).join(', ')} e mais ${unique.length - MAX_NAMES}`;
}

/**
 * Traduz o resultado da revalidação em avisos para quem abriu o kit.
 *
 * Um kit reaberto semanas depois mostrava preços e disponibilidade antigos como
 * se fossem atuais. Nada aqui corrige o preço sozinho — só diz o que mudou, para
 * o vendedor decidir antes de mandar o orçamento.
 */
export function buildKitRevalidationMessages({
  price,
  stockAlerts,
  stockUnknown,
}: {
  price: KitPriceValidationResult;
  stockAlerts: StockAlert[];
  stockUnknown?: boolean;
}): KitRevalidationMessage[] {
  const messages: KitRevalidationMessage[] = [];

  if (price.status === 'changed') {
    messages.push({
      key: 'price-changed',
      title: 'Preços mudaram no catálogo',
      description: `Revise antes de gerar o orçamento: ${nameList(price.productNames)}.`,
    });
  }

  if (price.status === 'unavailable') {
    messages.push({
      key: 'price-unavailable',
      title: 'Itens deste kit não estão mais disponíveis',
      description: 'Remova ou troque os itens para voltar a orçar este kit.',
    });
  }

  const alertNames = stockAlerts
    .filter((alert) => alert.deficit > 0)
    .map((alert) => alert.itemName);
  if (alertNames.length > 0) {
    messages.push({
      key: 'stock-short',
      title: 'Estoque insuficiente para a quantidade do kit',
      description: nameList(alertNames),
    });
  } else if (stockUnknown) {
    messages.push({
      key: 'stock-unknown',
      title: 'Não foi possível confirmar o estoque',
      description: 'Confira a disponibilidade antes de fechar o orçamento.',
    });
  }

  return messages;
}
