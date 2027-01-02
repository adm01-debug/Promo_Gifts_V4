import { Ban } from 'lucide-react';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import type { Quote } from '@/hooks/quotes';
import { canCancelQuoteStatus } from '@/hooks/quotes/useQuoteLifecycle';

interface QuoteRowCancelItemProps {
  quote: Quote;
  onCancel: (id: string) => void;
}

/** Item "Cancelar orçamento" do menu da linha: orçamento não é apagado, só cancelado. */
export function QuoteRowCancelItem({ quote, onCancel }: QuoteRowCancelItemProps) {
  const quoteId = quote.id;
  if (!canCancelQuoteStatus(quote.status)) return null;

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        data-testid={`quote-row-menu-cancel-${quote.id}`}
        className="text-destructive"
        disabled={!quoteId}
        onClick={() => quoteId && onCancel(quoteId)}
      >
        <Ban className="mr-2 h-4 w-4" /> Cancelar orçamento
      </DropdownMenuItem>
    </>
  );
}
