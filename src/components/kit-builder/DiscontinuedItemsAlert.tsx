/**
 * Discontinued Items Alert
 * Checks if any items in a kit are marked inactive and alerts the user
 */

import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getKitItemLineId, type KitBox, type KitItem } from '@/lib/kit-builder';
import { useQuery } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';
import { Button } from '@/components/ui/button';

interface DiscontinuedItemsAlertProps {
  items: KitItem[];
  /** Caixa escolhida no kit: também precisa existir no catálogo. */
  box?: KitBox | null;
  /** Abre a troca da linha (item ou caixa) que saiu do catálogo. */
  onReplace?: (line: { isBox: boolean; lineId: string }) => void;
}

interface DiscontinuedLine {
  /** Chave estável da linha: `lineId` do item ou `id` da caixa. */
  lineId: string;
  isBox: boolean;
  name: string;
  sku: string;
}

/** `active` é o campo do catálogo; `is_active` é o nome legado. */
function isInactive(record: { active?: boolean; is_active?: boolean }): boolean {
  return record.active === false || record.is_active === false;
}

export function DiscontinuedItemsAlert({ items, box, onReplace }: DiscontinuedItemsAlertProps) {
  const lines: DiscontinuedLine[] = [
    ...items.map((item) => ({
      lineId: getKitItemLineId(item),
      isBox: false,
      name: item.name,
      sku: item.sku,
    })),
    ...(box
      ? [{ lineId: box.id, isBox: true, name: box.name, sku: box.sku }]
      : []),
  ];
  const ids = lines.map((line) => line.lineId.split(':')[0]);

  const query = useQuery({
    queryKey: ['discontinued-check', ids.join(',')],
    queryFn: async () => {
      if (ids.length === 0) return [];
      const { records } = await dbInvoke<{ id: string; active?: boolean; is_active?: boolean }>({
        table: 'products',
        operation: 'select',
        filters: { id: ids },
        limit: 50,
      });
      return records ?? [];
    },
    enabled: ids.length > 0,
    retry: false,
    staleTime: 60_000,
  });

  if (lines.length === 0) return null;

  if (query.isError) {
    return (
      <Card className="border-warning/50 bg-warning/5">
        <CardContent className="flex items-start gap-3 pt-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-warning" />
          Não foi possível conferir se os produtos do kit continuam no catálogo.
        </CardContent>
      </Card>
    );
  }

  if (!query.isSuccess) return null;

  const found = new Map((query.data ?? []).map((record) => [record.id, record]));
  const discontinued = lines.filter((line) => {
    const record = found.get(line.lineId.split(':')[0]);
    return !record || isInactive(record);
  });

  if (discontinued.length === 0) return null;

  return (
    <Card className="border-destructive/50 bg-destructive/5">
      <CardContent className="pt-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" />
          <div className="flex-1 space-y-2">
            <h4 className="text-sm font-medium text-destructive">
              {discontinued.length}{' '}
              {discontinued.length === 1
                ? 'produto fora do catálogo'
                : 'produtos fora do catálogo'}
            </h4>
            <div className="space-y-1">
              {discontinued.map((line) => (
                <div key={line.lineId} className="flex items-center gap-2 text-sm">
                  <Badge variant="destructive" className="text-[10px]">
                    Fora do catálogo
                  </Badge>
                  <span className="font-medium">{line.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{line.sku}</span>
                  {onReplace && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => onReplace({ isBox: line.isBox, lineId: line.lineId })}
                    >
                      Trocar {line.name}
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
