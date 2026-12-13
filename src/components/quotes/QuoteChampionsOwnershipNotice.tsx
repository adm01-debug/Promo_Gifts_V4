import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CHAMPIONS_OWNERSHIP_DETAIL,
  CHAMPIONS_OWNERSHIP_MESSAGE,
} from '@/lib/quotes/champions-ownership';

interface QuoteChampionsOwnershipNoticeProps {
  className?: string;
}

/**
 * Aviso curto no lugar das ações de aprovar, recusar, converter em pedido e
 * gerar link de aprovação — tudo isso é feito no Promo Champions
 * (`src/lib/quotes/champions-ownership.ts`). Sem link: não há URL do
 * Champions configurada no front.
 */
export function QuoteChampionsOwnershipNotice({ className }: QuoteChampionsOwnershipNoticeProps) {
  return (
    <span
      role="note"
      title={CHAMPIONS_OWNERSHIP_DETAIL}
      data-testid="quote-champions-ownership-notice"
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border/60 px-2.5 py-0.5 text-[11px] text-muted-foreground',
        className,
      )}
    >
      <Info className="h-3 w-3" aria-hidden="true" />
      {CHAMPIONS_OWNERSHIP_MESSAGE}
    </span>
  );
}
