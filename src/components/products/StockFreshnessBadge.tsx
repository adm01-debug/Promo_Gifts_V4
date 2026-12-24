/**
 * StockFreshnessBadge (P0 #44)
 *
 * Mostra há quanto tempo o estoque deste item foi sincronizado com o fornecedor.
 * A data vem de `variant_supplier_sources.stock_synced_at` (Ouro, via
 * `useStockFreshness`), não de `last_sync_at`/`last_stock_update_at` — esses são
 * carimbados com `now()` pelo enriquecimento e mentem sobre a fonte.
 *
 * Mesmo vocabulário visual e mesmas faixas do `PriceFreshnessBadge`: o vendedor
 * já sabe ler "próximo do limite" e "pode estar defasado".
 */
import { memo } from 'react';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle } from 'lucide-react';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getStockFreshness, type StockFreshnessStatus } from '@/utils/stock-freshness';

const STATUS_STYLES: Record<StockFreshnessStatus, { color: string; Icon: typeof Clock }> = {
  fresh: { color: 'text-emerald-700 dark:text-emerald-400', Icon: CheckCircle2 },
  aging: { color: 'text-amber-700 dark:text-amber-300', Icon: Clock },
  stale: { color: 'text-amber-700 dark:text-amber-300', Icon: AlertTriangle },
  unknown: { color: 'text-muted-foreground', Icon: HelpCircle },
};

const STATUS_A11Y: Record<StockFreshnessStatus, string> = {
  fresh: 'Estoque atualizado',
  aging: 'Estoque próximo do limite de validade',
  stale: 'Estoque possivelmente defasado',
  unknown: 'Estoque sem informação de sincronização',
};

export interface StockFreshnessBadgeProps {
  stockSyncedAt?: Date | string | null;
  thresholdDays?: number | null;
  variant?: 'compact' | 'icon-only' | 'inline';
  className?: string;
  /** Renderiza mesmo quando fresco/sem informação (variantes compact/icon-only). */
  alwaysShow?: boolean;
}

export const StockFreshnessBadge = memo(
  ({
    stockSyncedAt,
    thresholdDays,
    variant = 'inline',
    className,
    alwaysShow = false,
  }: StockFreshnessBadgeProps) => {
    const freshness = getStockFreshness(stockSyncedAt, thresholdDays);
    const { color, Icon } = STATUS_STYLES[freshness.status];

    // Em compact/icon-only o badge só aparece quando há o que avisar: num
    // catálogo de 20 mil itens, um ícone verde em cada card é ruído.
    if (!alwaysShow && variant !== 'inline' && !freshness.shouldWarn) return null;

    const ariaLabel = `${STATUS_A11Y[freshness.status]}. ${freshness.label}`;

    const icon = <Icon className={cn('h-3.5 w-3.5 shrink-0', color)} aria-hidden="true" />;

    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={cn(
                'inline-flex items-center gap-1 text-xs',
                color,
                variant === 'inline' && 'font-medium',
                className,
              )}
              aria-label={ariaLabel}
              role="img"
            >
              {icon}
              {variant === 'compact' && (
                <span className="tabular-nums">
                  {freshness.daysSinceUpdate === null ? '—' : `há ${freshness.daysSinceUpdate}d`}
                </span>
              )}
              {variant === 'inline' && <span>{freshness.label}</span>}
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <div className="space-y-1 text-xs leading-snug">
              <div className="font-medium">{STATUS_A11Y[freshness.status]}</div>
              <div className="text-muted-foreground">{freshness.tooltip}</div>
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  },
);

StockFreshnessBadge.displayName = 'StockFreshnessBadge';
