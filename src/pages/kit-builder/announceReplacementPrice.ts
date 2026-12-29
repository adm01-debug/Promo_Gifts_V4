import { toast } from 'sonner';
import { formatCurrency, type KitItem } from '@/lib/kit-builder';
import { summarizeReplacementPrice } from '@/lib/kit-builder/replace-item';

/** FT-129: troca de item precisa mostrar o efeito no preço, não só concluir em silêncio. */
export function announceReplacementPrice(previous: KitItem | undefined, next: KitItem) {
  const summary = summarizeReplacementPrice(previous, next);
  if (!summary) {
    toast('Item trocado', {
      description: 'A quantidade da linha foi mantida. Preço do substituto ainda não confirmado.',
    });
    return;
  }
  const variation =
    summary.deltaTotal === 0
      ? 'sem alteração de preço'
      : `${summary.deltaTotal > 0 ? '+' : '-'}${formatCurrency(Math.abs(summary.deltaTotal))} no total`;
  toast('Item trocado', {
    description: `${summary.quantity} un. mantidas. ${formatCurrency(summary.previousUnitPrice)} → ${formatCurrency(summary.nextUnitPrice)} por unidade, ${variation}.`,
  });
}
