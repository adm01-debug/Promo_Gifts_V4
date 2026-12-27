/**
 * Discontinued Items Alert
 * Avisa quando um item ou a caixa do kit saiu do catálogo.
 */

import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { KitBox, KitItem } from '@/lib/kit-builder';
import { useQuery } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';

interface DiscontinuedItemsAlertProps {
  items: KitItem[];
  box?: KitBox | null;
}

export function DiscontinuedItemsAlert({ items, box }: DiscontinuedItemsAlertProps) {
  const lines = [...(box ? [box] : []), ...items];
  const productIds = [...new Set(lines.map((line) => line.id))].sort();

  // Pergunta quem continua ativo: para o vendedor a linha desativada nem volta
  // na consulta (RLS), então filtrar por "inativo" nunca encontrava nada.
  const { data: activeIds, isError } = useQuery({
    queryKey: ['discontinued-check', productIds.join(',')],
    queryFn: async () => {
      const result = await dbInvoke<{ id: string; active: boolean | null }>({
        table: 'products',
        operation: 'select',
        select: 'id,active',
        filters: { id: productIds },
        limit: productIds.length,
        countMode: 'none',
      });
      return result.records.filter((row) => row.active === true).map((row) => row.id);
    },
    enabled: productIds.length > 0,
    staleTime: 60_000,
  });

  if (isError) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        Não foi possível conferir se os produtos do kit continuam no catálogo.
      </p>
    );
  }

  const available = new Set(activeIds);
  const discontinued = activeIds
    ? [...new Map(lines.map((line) => [line.id, line])).values()].filter(
        (line) => !available.has(line.id),
      )
    : [];

  if (discontinued.length === 0) return null;

  return (
    <Card role="alert" className="border-destructive/50 bg-destructive/5">
      <CardContent className="pt-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" />
          <div className="flex-1 space-y-2">
            <h4 className="text-sm font-medium text-destructive">
              {discontinued.length}{' '}
              {discontinued.length === 1 ? 'produto fora do catálogo' : 'produtos fora do catálogo'}
            </h4>
            <p className="text-xs text-muted-foreground">
              Troque antes de gerar o orçamento: estes produtos não estão mais ativos.
            </p>
            <div className="space-y-1">
              {discontinued.map((line) => (
                <div key={line.id} className="flex items-center gap-2 text-sm">
                  <Badge variant="destructive" className="text-[10px]">
                    {line.id === box?.id ? 'Caixa' : 'Item'}
                  </Badge>
                  <span className="font-medium">{line.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{line.sku}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
