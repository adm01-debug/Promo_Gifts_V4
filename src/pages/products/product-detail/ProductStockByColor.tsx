/**
 * ProductStockByColor (P0 #44)
 *
 * Badge de frescor do estoque + seletor de estoque por cor. Extraído do
 * `ProductDetailHero` para manter o hero abaixo do limite de tamanho do repo e
 * concentrar a lógica de estoque num único componente.
 */
import { Package } from 'lucide-react';

import { StockFreshnessBadge } from '@/components/products/StockFreshnessBadge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useStockAvailability } from '@/hooks/products/useStockAvailability';
import { cn } from '@/lib/utils';
import { sortVariationsByColor } from '@/utils/colorSorting';
import {
  formatNextArrival,
  formatStockInformedAt,
  pickNextArrival,
} from '@/utils/stock-availability';
import type { ProductVariation } from '@/types/product-catalog';

export interface ProductStockByColorProps {
  variations: ProductVariation[] | null | undefined;
  selectedVariation: ProductVariation | null | undefined;
  onSelectVariation: (variation: ProductVariation) => void;
  /** Data real da sincronização de estoque (bronze). `null` = sem informação. */
  stockSyncedAt: string | null;
  /** Classe do badge de estoque total, quando o produto não tem variações. */
  fallbackStockClass: string;
  totalStock: number | null | undefined;
}

export function ProductStockByColor({
  variations,
  selectedVariation,
  onSelectVariation,
  stockSyncedAt,
  fallbackStockClass,
  totalStock,
}: ProductStockByColorProps) {
  const hasVariations = !!variations && variations.length > 0;
  const { consultStatus, consultIds, forecastsByVariant, forecastsReady, forecastsFailed } =
    useStockAvailability((variations ?? []).map((v) => v.id));

  const scope = selectedVariation ? [selectedVariation] : (variations ?? []);
  const nextArrival = pickNextArrival(scope.flatMap((v) => forecastsByVariant.get(v.id) ?? []));
  const scopeHasConsult = scope.some((v) => consultIds.has(v.id));
  let arrivalText: string | null = null;
  if (forecastsFailed) arrivalText = 'Não foi possível consultar a previsão de chegada';
  else if (nextArrival) arrivalText = formatNextArrival(nextArrival);
  else if (forecastsReady && scopeHasConsult) arrivalText = 'Sem previsão informada';

  return (
    <>
      {hasVariations && stockSyncedAt && (
        <StockFreshnessBadge stockSyncedAt={stockSyncedAt} variant="inline" alwaysShow />
      )}

      {hasVariations ? (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/50">
            Estoque por cor
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {sortVariationsByColor(variations).map((variation: ProductVariation) => {
              const isSelected = selectedVariation?.id === variation.id;
              const stock = Math.max(0, variation.stock ?? 0);
              const isConsult = consultIds.has(variation.id);
              // Zero só vira "Sem estoque" depois de confirmado que não é CONSULTE.
              let chipText =
                stock >= 1000 ? `${(stock / 1000).toFixed(1)}k` : stock.toLocaleString('pt-BR');
              let fullText = `${stock.toLocaleString('pt-BR')} un.`;
              let ariaText = `${stock} unidades`;
              if (isConsult) [chipText, fullText, ariaText] = Array<string>(3).fill('Sob consulta');
              else if (stock === 0 && consultStatus === 'ready')
                [chipText, fullText, ariaText] = Array<string>(3).fill('Sem estoque');
              else if (stock === 0 && consultStatus !== 'unsupported') {
                chipText = consultStatus === 'loading' ? '…' : '—';
                [fullText, ariaText] = Array<string>(2).fill('estoque não conferido');
              }
              const isZero =
                !isConsult &&
                stock === 0 &&
                (consultStatus === 'ready' || consultStatus === 'unsupported');
              return (
                <Tooltip key={variation.id}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => onSelectVariation(variation)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectVariation(variation);
                        }
                      }}
                      aria-label={`Cor ${variation.color?.name || 'sem nome'}, ${ariaText}`}
                      className={cn(
                        'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] font-medium transition-all duration-200',
                        !isSelected &&
                          'border border-border/30 bg-secondary/30 hover:bg-secondary/50',
                        isZero && 'opacity-40',
                      )}
                      style={
                        isSelected
                          ? {
                              backgroundColor: variation.color?.hex
                                ? `${variation.color.hex}15`
                                : undefined,
                              border: variation.color?.hex
                                ? `1.5px solid ${variation.color.hex}`
                                : undefined,
                              boxShadow: variation.color?.hex
                                ? `0 0 0 2px ${variation.color.hex}20`
                                : undefined,
                            }
                          : undefined
                      }
                    >
                      <div
                        className="h-3 w-3 shrink-0 rounded-full border border-border/40"
                        style={{ backgroundColor: variation.color?.hex || '#CCC' }}
                      />
                      <span
                        className={cn(
                          isZero
                            ? 'text-destructive'
                            : isConsult || stock < 100
                              ? 'text-warning'
                              : 'text-muted-foreground',
                        )}
                      >
                        {chipText}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {variation.color?.name || 'Cor'}: {fullText}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </div>
      ) : (
        <span
          className={cn(
            'inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
            fallbackStockClass,
          )}
        >
          <Package className="h-3.5 w-3.5" />
          {totalStock === 0
            ? 'Sem estoque'
            : `${Math.max(0, totalStock ?? 0).toLocaleString('pt-BR')} un.`}
        </span>
      )}

      <div className="space-y-0.5 text-[11px] text-muted-foreground" data-testid="pdp-stock-status">
        {consultStatus === 'error' && (
          <p role="alert" className="text-destructive">
            Não foi possível conferir a situação do estoque
          </p>
        )}
        {selectedVariation && consultIds.has(selectedVariation.id) && (
          <p className="font-medium text-warning">
            {selectedVariation.color?.name || 'Cor'}: Sob consulta
          </p>
        )}
        {arrivalText && <p>{arrivalText}</p>}
        <p>{formatStockInformedAt(stockSyncedAt)}</p>
      </div>
    </>
  );
}
