/**
 * SupplierPrintPositions — bloco recolhível da PDP: "Posições segundo o fornecedor".
 * Referência de conferência (Spot); não substitui a tabela interna de gravação/preço.
 * Some quando o produto não tem posições do fornecedor.
 */
import { memo } from 'react';
import { ChevronDown, Factory } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useProductPrintPositions } from '@/hooks/products/useProductPrintPositions';

export const SupplierPrintPositions = memo(({ productId }: { productId: string }) => {
  const { data: positions = [], isLoading } = useProductPrintPositions(productId);

  if (isLoading) return <Skeleton className="mt-4 h-9 w-full rounded-lg" />;
  if (positions.length === 0) return null;

  return (
    <Collapsible className="mt-4 rounded-xl border border-border/50 bg-background/50">
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Factory className="h-3.5 w-3.5 text-primary" />
          Posições segundo o fornecedor
          <Badge variant="secondary" className="text-[10px]">
            {positions.length}
          </Badge>
        </span>
        <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 px-4 pb-3">
        <p className="text-[11px] text-muted-foreground">
          Referência para conferir a medida de gravação. O preço segue a tabela interna.
        </p>
        {positions.map((p) => (
          <div key={p.id} className="rounded-lg border border-border/40 bg-secondary/30 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium">{p.rotulo}</span>
              {p.areaLabel && (
                <span className="text-[11px] text-muted-foreground">Área: {p.areaLabel}</span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {p.tecnicas.map((t, i) => (
                <Badge key={`${t.nome}-${i}`} variant="outline" className="text-[10px] font-normal">
                  {t.nome}
                  {t.maxCores ? ` · até ${t.maxCores} ${t.maxCores === 1 ? 'cor' : 'cores'}` : ''}
                </Badge>
              ))}
            </div>
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
});

SupplierPrintPositions.displayName = 'SupplierPrintPositions';
