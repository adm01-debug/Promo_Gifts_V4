/** Linha cujo produto saiu do catálogo depois do orçamento. */
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export function RemovedProductBadge() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className="bg-destructive/8 gap-1 border-destructive/40 text-xs text-destructive"
          >
            <AlertTriangle className="h-3 w-3" />
            Produto removido do catálogo
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <p className="text-xs">
            Este produto foi removido do catálogo após o orçamento ser criado. Os valores foram
            preservados para referência histórica.
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
