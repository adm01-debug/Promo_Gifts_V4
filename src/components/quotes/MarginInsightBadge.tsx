/**
 * MarginInsightBadge — com markup de negociação ativo, mostra o desconto que o cliente vê
 * (aparente) ao lado do desconto real, que é o que conta para a alçada.
 */
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Info } from 'lucide-react';

interface MarginInsightBadgeProps {
  /** Desconto aparente do orçamento (o que o cliente vê), em %. */
  apparentDiscountPercent: number;
  /** Desconto real sobre o subtotal sem markup, em %. */
  realDiscountPercent?: number;
  /** Markup de negociação aplicado, em %. Sem markup não há o que comparar. */
  markupPercent?: number;
  className?: string;
}

export function MarginInsightBadge({
  apparentDiscountPercent,
  realDiscountPercent,
  markupPercent = 0,
  className,
}: MarginInsightBadgeProps) {
  if (markupPercent <= 0 || realDiscountPercent === undefined) return null;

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
              Aparente {apparentDiscountPercent.toFixed(1)}% · Real {realDiscountPercent.toFixed(1)}
              %
            </span>
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="top" className=" ">
          <p className="mb-1 font-medium">Margem de negociação ativa</p>
          <p className="text-muted-foreground">
            Markup interno: <strong>+{markupPercent.toFixed(1)}%</strong>
            <br />
            Cliente vê desconto de <strong>{apparentDiscountPercent.toFixed(1)}%</strong>
            <br />
            Desconto real (alçada):{' '}
            <strong>
              {realDiscountPercent.toLocaleString('pt-BR', {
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
