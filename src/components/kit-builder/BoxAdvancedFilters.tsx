/** Filtros avançados de caixa: medidas, preço, tipo, acabamento e material. */
import { useId, useMemo } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { DecimalFilterInput } from '@/components/kit-builder/DecimalFilterInput';
import type { BoxFilters, KitBox } from '@/lib/kit-builder/types';
import { cn } from '@/lib/utils';

interface BoxAdvancedFiltersProps {
  filters: BoxFilters;
  onFiltersChange: (filters: BoxFilters) => void;
  /** Caixas em vista: definem o alcance dos controles deslizantes. */
  boxes: KitBox[];
  boxTypes: string[];
  finishes: string[];
  materials: string[];
  materialCounts: Map<string, number>;
  onToggleMaterial: (material: string) => void;
  /** Ausente quando não há filtro ativo. */
  onClear?: () => void;
}

type RangeLabel = 'altura' | 'largura' | 'preço' | 'profundidade';

const isInverted = (min?: number, max?: number) =>
  min !== undefined && max !== undefined && min > max;

export function BoxAdvancedFilters({
  filters,
  onFiltersChange,
  boxes,
  boxTypes,
  finishes,
  materials,
  materialCounts,
  onToggleMaterial,
  onClear,
}: BoxAdvancedFiltersProps) {
  const rangeMessageId = useId();
  const fieldId = useId();
  const maxDims = useMemo(() => {
    let w = 0,
      h = 0,
      d = 0;
    boxes.forEach((b) => {
      if (b.internalWidth > w) w = b.internalWidth;
      if (b.internalHeight > h) h = b.internalHeight;
      if (b.internalDepth > d) d = b.internalDepth;
    });
    return { width: Math.ceil(w) || 50, height: Math.ceil(h) || 50, depth: Math.ceil(d) || 50 };
  }, [boxes]);

  const inverted: Array<[RangeLabel, boolean]> = [
    ['largura', isInverted(filters.minWidth, filters.maxWidth)],
    ['altura', isInverted(filters.minHeight, filters.maxHeight)],
    ['profundidade', isInverted(filters.minDepth, filters.maxDepth)],
    ['preço', isInverted(filters.minPrice, filters.maxPrice)],
  ];
  const invalidRangeLabels = inverted.flatMap(([label, invalid]) => (invalid ? [label] : []));
  const rangeError = (label: RangeLabel) =>
    invalidRangeLabels.includes(label) ? rangeMessageId : undefined;

  return (
    <Card className="border-dashed">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-2 text-sm font-semibold">
            <SlidersHorizontal className="h-4 w-4" />
            Filtros Avançados
          </h4>
          {onClear && (
            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={onClear}>
              <X className="h-3 w-3" />
              Limpar
            </Button>
          )}
        </div>

        {invalidRangeLabels.length > 0 && (
          <p
            id={rangeMessageId}
            role="alert"
            className="rounded-md border border-warning/30 bg-warning/10 p-2 text-xs text-warning"
          >
            Revise {invalidRangeLabels.join(', ')}: o valor mínimo não pode ser maior que o máximo.
            Essas faixas não estão sendo aplicadas até a correção.
          </p>
        )}

        {/* Dimension ranges. The minimum is sufficient for most kit
            calculations; the upper bound keeps large packaging out of
            a constrained commercial search. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2" role="group" aria-labelledby={`${fieldId}-largura`}>
            <Label id={`${fieldId}-largura`} className="text-xs text-muted-foreground">
              Largura mín:{' '}
              <span className="font-semibold text-foreground">{filters.minWidth || 0}cm</span>
            </Label>
            <Slider
              min={0}
              max={maxDims.width}
              step={1}
              aria-label="Largura mínima em centímetros"
              value={[filters.minWidth || 0]}
              onValueChange={([v]) => onFiltersChange({ ...filters, minWidth: v || undefined })}
            />
            <DecimalFilterInput
              label="Largura máxima em centímetros"
              value={filters.maxWidth}
              onChange={(value) => onFiltersChange({ ...filters, maxWidth: value })}
              placeholder="Máx."
              rangeErrorId={rangeError('largura')}
            />
          </div>
          <div className="space-y-2" role="group" aria-labelledby={`${fieldId}-altura`}>
            <Label id={`${fieldId}-altura`} className="text-xs text-muted-foreground">
              Altura mín:{' '}
              <span className="font-semibold text-foreground">{filters.minHeight || 0}cm</span>
            </Label>
            <Slider
              min={0}
              max={maxDims.height}
              step={1}
              aria-label="Altura mínima em centímetros"
              value={[filters.minHeight || 0]}
              onValueChange={([v]) => onFiltersChange({ ...filters, minHeight: v || undefined })}
            />
            <DecimalFilterInput
              label="Altura máxima em centímetros"
              value={filters.maxHeight}
              onChange={(value) => onFiltersChange({ ...filters, maxHeight: value })}
              placeholder="Máx."
              rangeErrorId={rangeError('altura')}
            />
          </div>
          <div className="space-y-2" role="group" aria-labelledby={`${fieldId}-profundidade`}>
            <Label id={`${fieldId}-profundidade`} className="text-xs text-muted-foreground">
              Profundidade mín:{' '}
              <span className="font-semibold text-foreground">{filters.minDepth || 0}cm</span>
            </Label>
            <Slider
              min={0}
              max={maxDims.depth}
              step={1}
              aria-label="Profundidade mínima em centímetros"
              value={[filters.minDepth || 0]}
              onValueChange={([v]) => onFiltersChange({ ...filters, minDepth: v || undefined })}
            />
            <DecimalFilterInput
              label="Profundidade máxima em centímetros"
              value={filters.maxDepth}
              onChange={(value) => onFiltersChange({ ...filters, maxDepth: value })}
              placeholder="Máx."
              rangeErrorId={rangeError('profundidade')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2" role="group" aria-labelledby={`${fieldId}-preco`}>
            <Label id={`${fieldId}-preco`} className="text-xs text-muted-foreground">
              Faixa de preço (R$)
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <DecimalFilterInput
                label="Preço mínimo"
                value={filters.minPrice}
                onChange={(value) => onFiltersChange({ ...filters, minPrice: value })}
                placeholder="Mín."
                rangeErrorId={rangeError('preço')}
              />
              <DecimalFilterInput
                label="Preço máximo"
                value={filters.maxPrice}
                onChange={(value) => onFiltersChange({ ...filters, maxPrice: value })}
                placeholder="Máx."
                rangeErrorId={rangeError('preço')}
              />
            </div>
          </div>

          {boxTypes.length > 0 && (
            <div className="space-y-2">
              <Label id={`${fieldId}-tipo`} className="text-xs text-muted-foreground">
                Tipo de embalagem
              </Label>
              <Select
                value={filters.boxType || '_all'}
                onValueChange={(value) =>
                  onFiltersChange({
                    ...filters,
                    boxType: value === '_all' ? undefined : value,
                  })
                }
              >
                <SelectTrigger className="w-full" aria-labelledby={`${fieldId}-tipo`}>
                  <SelectValue placeholder="Todos os tipos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">Todos os tipos</SelectItem>
                  {boxTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {finishes.length > 0 && (
            <div className="space-y-2">
              <Label id={`${fieldId}-acabamento`} className="text-xs text-muted-foreground">
                Acabamento
              </Label>
              <Select
                value={filters.finish || '_all'}
                onValueChange={(value) =>
                  onFiltersChange({
                    ...filters,
                    finish: value === '_all' ? undefined : value,
                  })
                }
              >
                <SelectTrigger className="w-full" aria-labelledby={`${fieldId}-acabamento`}>
                  <SelectValue placeholder="Todos os acabamentos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_all">Todos os acabamentos</SelectItem>
                  {finishes.map((finish) => (
                    <SelectItem key={finish} value={finish}>
                      {finish}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Material filter — multi-seleção com contagem por material */}
        {materials.length > 0 && (
          <div className="space-y-2" role="group" aria-labelledby={`${fieldId}-material`}>
            <Label id={`${fieldId}-material`} className="text-xs text-muted-foreground">
              Material
            </Label>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {materials.map((m) => {
                const count = materialCounts.get(m) ?? 0;
                const checked = (filters.material ?? []).includes(m);
                const checkboxId = `box-material-${m}`;
                return (
                  <div key={m} className="flex items-center gap-2">
                    <Checkbox
                      id={checkboxId}
                      checked={checked}
                      disabled={count === 0 && !checked}
                      onCheckedChange={() => onToggleMaterial(m)}
                    />
                    <Label
                      htmlFor={checkboxId}
                      className={cn(
                        'cursor-pointer text-sm font-normal',
                        count === 0 && !checked && 'cursor-not-allowed text-muted-foreground',
                      )}
                    >
                      {m} <span className="text-xs text-muted-foreground">({count})</span>
                    </Label>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
