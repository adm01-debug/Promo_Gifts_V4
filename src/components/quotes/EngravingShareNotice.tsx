import { AlertTriangle } from 'lucide-react';
import { engravingShareAboveLimit } from '@/lib/quotes/engravingShare';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

/** Aviso interno do construtor: não bloqueia e não vai para a proposta. */
export function EngravingShareNotice({ item }: { item: QuoteItem }) {
  const percentual = engravingShareAboveLimit(item);
  if (percentual === null) return null;
  return (
    <p
      role="status"
      data-testid="engraving-share-notice"
      className="flex items-center gap-1.5 text-[11px] text-warning"
    >
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />A gravação é {percentual}% do
      valor do item. Confira antes de enviar.
    </p>
  );
}
