import { useId } from 'react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { filterBoxes } from '@/hooks/kit-builder/useKitBuilderQueries';
import type { BoxFilters, KitBox } from '@/lib/kit-builder';

interface BoxFinishSelectProps {
  finishes: string[];
  catalog: KitBox[];
  filters: BoxFilters;
  onFiltersChange: (filters: BoxFilters) => void;
}

/**
 * Quantas caixas cada acabamento libera: respeita os demais filtros (inclusive
 * material), nunca o próprio acabamento.
 */
export function countByFinish(catalog: KitBox[], filters: BoxFilters): Map<string, number> {
  const materials = new Set(filters.material ?? []);
  const counts = new Map<string, number>();
  for (const box of filterBoxes(catalog, filters.search ?? null, {
    ...filters,
    finish: undefined,
  })) {
    if (!box.finish || (materials.size > 0 && !materials.has(box.material ?? ''))) continue;
    counts.set(box.finish, (counts.get(box.finish) ?? 0) + 1);
  }
  return counts;
}

export function BoxFinishSelect({
  finishes,
  catalog,
  filters,
  onFiltersChange,
}: BoxFinishSelectProps) {
  const counts = countByFinish(catalog, filters);
  const labelId = useId();

  return (
    <div className="space-y-2">
      <Label id={labelId} className="text-xs text-muted-foreground">
        Acabamento
      </Label>
      <Select
        value={filters.finish || '_all'}
        onValueChange={(value) =>
          onFiltersChange({ ...filters, finish: value === '_all' ? undefined : value })
        }
      >
        <SelectTrigger className="w-full" aria-labelledby={labelId}>
          <SelectValue placeholder="Todos os acabamentos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="_all">Todos os acabamentos</SelectItem>
          {finishes.map((finish) => (
            <SelectItem key={finish} value={finish}>
              {finish} ({counts.get(finish) ?? 0})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
