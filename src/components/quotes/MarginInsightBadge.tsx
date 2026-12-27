/**
 * MarginInsightBadge — badge inline com a margem do orçamento atual vs mediana histórica do vendedor.
 * Verde se acima da mediana; âmbar se abaixo. As duas são margem real, calculadas com a mesma conta.
 */
import { useQuery } from '@tanstack/react-query';
import { lerMedianaDeMargem } from '@/lib/quotes/sellerMarginMedian';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { TrendingUp, TrendingDown, Info } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface MarginInsightBadgeProps {
  /** Margem (ou desconto) aparente do orçamento atual em %. */
  currentMarginPercent: number;
  /** Quando informado e > 0, o componente entra em "modo dual": exibe aparente vs real. */
  realMarginPercent?: number;
  /** Markup de negociação aplicado, em %. Quando > 0 ativa o modo dual. */
  markupPercent?: number;
  className?: string;
}

export function MarginInsightBadge({
  currentMarginPercent,
  realMarginPercent,
  markupPercent,
  className,
}: MarginInsightBadgeProps) {
  const { user } = useAuth();
  const userId = user?.id;
  const effectiveMarkupPercent = markupPercent ?? 0;
  const effectiveRealMarginPercent = realMarginPercent ?? 0;
  const dualMode = effectiveMarkupPercent > 0 && realMarginPercent !== undefined;

  const { data: median } = useQuery({
    queryKey: ['seller-margin-median', userId],
    enabled: !!userId && !dualMode,
    queryFn: () => (userId ? lerMedianaDeMargem(userId) : null),
    staleTime: 1000 * 60 * 10,
  });

  // Modo dual: mostra desconto APARENTE (cliente vê) vs REAL (alçada).
  if (dualMode) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge
              variant="outline"
              className={`gap-1.5 border-warning/30 bg-warning/10 text-warning ${className ?? ''}`}
            >
              <Info className="h-3 w-3" />
              <span className="text-[11px] font-medium">
                Aparente {currentMarginPercent.toFixed(1)}% · Real{' '}
                {effectiveRealMarginPercent.toFixed(1)}%
              </span>
            </Badge>
          </TooltipTrigger>
          <TooltipContent side="top" className=" ">
            <p className="mb-1 font-medium">Margem de negociação ativa</p>
            <p className="text-muted-foreground">
              Markup interno: <strong>+{effectiveMarkupPercent.toFixed(1)}%</strong>
              <br />
              Cliente vê desconto de <strong>{currentMarginPercent.toFixed(1)}%</strong>
              <br />
              Desconto real (alçada):{' '}
              <strong>
                {effectiveRealMarginPercent.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                %
              </strong>
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  if (median === null || median === undefined) return null;

  const delta = currentMarginPercent - median;
  const isAbove = delta >= 0;
  const Icon = isAbove ? TrendingUp : TrendingDown;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className={`gap-1.5 ${
              isAbove
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-warning/30 bg-warning/10 text-warning'
            } ${className ?? ''}`}
          >
            <Icon className="h-3 w-3" />
            <span className="text-[11px] font-medium">
              {isAbove ? '+' : ''}
              {delta.toFixed(1)}pp vs mediana
            </span>
            <Info className="h-2.5 w-2.5 opacity-60" />
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="top" className=" ">
          <p className="mb-1 font-medium">Insight de margem</p>
          <p className="text-muted-foreground">
            Sua mediana histórica: <strong>{median.toFixed(1)}%</strong>
            <br />
            Este orçamento: <strong>{currentMarginPercent.toFixed(1)}%</strong>
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
