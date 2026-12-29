/**
 * Discontinued Items Alert
 * Avisa quando um item ou a caixa do kit saiu do catálogo.
 */

import { AlertTriangle, ArrowLeftRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { KitBox, KitItem } from '@/lib/kit-builder';
import { getKitItemLineId } from '@/lib/kit-builder/types';
import { useQuery } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';

interface DiscontinuedItemsAlertProps {
  items: KitItem[];
  box?: KitBox | null;
  /** Leva o vendedor à troca da linha; sem isto o alerta só avisa. */
  onReplace?: (line: { isBox: boolean; lineId: string }) => void;
}

export function DiscontinuedItemsAlert({ items, box, onReplace }: DiscontinuedItemsAlertProps) {
  const lines = [
    ...(box ? [{ id: box.id, name: box.name, sku: box.sku, isBox: true, lineId: box.id }] : []),
    ...items.map((item) => ({
      id: item.id,
      name: item.name,
      sku: item.sku,
      isBox: false,
      lineId: getKitItemLineId(item),
    })),
  ];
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
                    {line.isBox ? 'Caixa' : 'Item'}
                  </Badge>
                  <span className="min-w-0 truncate font-medium">{line.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{line.sku}</span>
                  {onReplace && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="ml-auto h-8 shrink-0 gap-1.5"
                      aria-label={`Trocar ${line.name}`}
                      onClick={() => onReplace({ isBox: line.isBox, lineId: line.lineId })}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Trocar
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
