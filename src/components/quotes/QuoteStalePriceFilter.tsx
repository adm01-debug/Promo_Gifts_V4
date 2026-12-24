import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface QuoteStalePriceFilterProps {
  staleCount: number;
  showOnlyStale: boolean;
  onToggle: () => void;
  /** Quando ausente, o botão "Confirmar todos" não aparece. */
  onConfirmAll?: () => void;
}

/**
 * Filtro "Preços a confirmar" do resumo do orçamento. Extraído de
 * QuoteBuilderSummaryColumn sem mudança de comportamento (o arquivo passava do
 * limite de tamanho).
 */
export function QuoteStalePriceFilter({
  staleCount,
  showOnlyStale,
  onToggle,
  onConfirmAll,
}: QuoteStalePriceFilterProps) {
  if (staleCount <= 0) return null;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 pb-3">
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-xl border-[1.5px] px-2.5 py-1 text-xs font-medium transition-all',
          showOnlyStale
            ? 'border-warning bg-warning/15 text-warning shadow-sm'
            : 'border-warning/40 bg-warning/5 text-warning hover:bg-warning/10',
        )}
        aria-pressed={showOnlyStale}
        aria-label={`Mostrar apenas ${staleCount} item(ns) com preço a confirmar`}
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>Preços a confirmar</span>
        <Badge
          variant="secondary"
          className="h-4 border-0 bg-warning px-1.5 text-[10px] text-warning-foreground"
        >
          {staleCount}
        </Badge>
        {showOnlyStale && <X className="ml-0.5 h-3 w-3" aria-hidden="true" />}
      </button>
      {onConfirmAll && (
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1.5 border-warning/40 px-2.5 text-xs text-warning hover:bg-warning/10 hover:text-warning"
          onClick={onConfirmAll}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Confirmar todos
        </Button>
      )}
    </div>
  );
}
