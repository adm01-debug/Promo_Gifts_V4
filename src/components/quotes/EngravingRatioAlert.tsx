import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';
import { ENGRAVING_WARNING_RATIO, isEngravingAboveLimit } from '@/lib/quotes/engravingRatio';
import { cn } from '@/lib/utils';

export function EngravingRatioAlert({ item, className }: { item: QuoteItem; className?: string }) {
  if (!isEngravingAboveLimit(item)) return null;
  return (
    <Alert
      role="status"
      data-testid="quote-item-engraving-alert"
      className={cn(
        'border-warning/40 bg-warning/10 px-2.5 py-2 [&>svg]:left-2.5 [&>svg]:top-2 [&>svg]:text-warning',
        className,
      )}
    >
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      <AlertDescription className="text-xs">
        A gravação passa de {ENGRAVING_WARNING_RATIO * 100}% do valor deste item. Confira antes de
        enviar.
      </AlertDescription>
    </Alert>
  );
}
