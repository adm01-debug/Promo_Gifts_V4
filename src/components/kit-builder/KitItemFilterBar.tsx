/**
 * Filtros do catálogo de itens do Kit Maker. No celular, os filtros além das
 * categorias abrem em gaveta para não empurrar os produtos para fora da tela.
 */
import { useMemo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useIsMobile } from '@/hooks/ui/use-mobile';
import type { ItemFilters, KitItem } from '@/lib/kit-builder';

const SORT_OPTIONS = ['name', 'price-asc', 'price-desc', 'relevance'] as const;

interface KitItemFilterBarProps {
  filters: ItemFilters;
  onFiltersChange: (filters: ItemFilters) => void;
  facetItems: KitItem[];
  shownCount: number;
  totalCount: number;
}

export function KitItemFilterBar({
  filters,
  onFiltersChange,
  facetItems,
  shownCount,
  totalCount,
}: KitItemFilterBarProps) {
  const isMobile = useIsMobile();

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    facetItems.forEach((item) => {
      if (item.category) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    });
    return counts;
  }, [facetItems]);
  const categories = useMemo(
    () => Array.from(categoryCounts.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [categoryCounts],
  );
  const materials = useMemo(
    () =>
      Array.from(
        new Set(facetItems.flatMap((item) => (item.material ? [item.material] : []))),
      ).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [facetItems],
  );

  const activeCount = [
    filters.material,
    filters.minPrice !== undefined,
    filters.maxPrice !== undefined,
    filters.maxVolume !== undefined,
    filters.onlyMeasured,
    filters.onlyPersonalizable,
  ].filter(Boolean).length;
  const hasActiveFilters = Boolean(
    activeCount || filters.search || filters.category || filters.onlyFitting,
  );
  const invalidPriceRange =
    filters.minPrice !== undefined &&
    filters.maxPrice !== undefined &&
    filters.minPrice > filters.maxPrice;

  const setPrice = (key: 'maxPrice' | 'minPrice', raw: string) =>
    onFiltersChange({ ...filters, [key]: raw ? Number(raw) : undefined });

  const controls = (
    <>
      {materials.length > 0 && (
        <Select
          value={filters.material || 'all'}
          onValueChange={(v) =>
            onFiltersChange({ ...filters, material: v === 'all' ? undefined : v })
          }
        >
          <SelectTrigger className="w-[180px]" aria-label="Material">
            <SelectValue placeholder="Material" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os materiais</SelectItem>
            {materials.map((material) => (
              <SelectItem key={material} value={material}>
                {material}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Select
        value={filters.sort || 'relevance'}
        onValueChange={(value) =>
          onFiltersChange({ ...filters, sort: SORT_OPTIONS.find((option) => option === value) })
        }
      >
        <SelectTrigger className="w-[180px]" aria-label="Ordenar">
          <SelectValue placeholder="Ordenar" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="relevance">Mais relevantes</SelectItem>
          <SelectItem value="name">Nome</SelectItem>
          <SelectItem value="price-asc">Menor preço</SelectItem>
          <SelectItem value="price-desc">Maior preço</SelectItem>
        </SelectContent>
      </Select>
      <div className="flex items-center gap-2">
        <Input
          aria-label="Preço mínimo"
          type="number"
          min="0"
          placeholder="Preço mín."
          className="w-28"
          value={filters.minPrice ?? ''}
          onChange={(event) => setPrice('minPrice', event.target.value)}
        />
        <Input
          aria-label="Preço máximo"
          type="number"
          min="0"
          placeholder="Preço máx."
          className="w-28"
          value={filters.maxPrice ?? ''}
          onChange={(event) => setPrice('maxPrice', event.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Switch
          id="only-personalizable"
          checked={filters.onlyPersonalizable ?? false}
          onCheckedChange={(checked) =>
            onFiltersChange({ ...filters, onlyPersonalizable: checked || undefined })
          }
        />
        <Label htmlFor="only-personalizable" className="cursor-pointer text-sm">
          Personalizável
        </Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch
          id="only-measured"
          checked={filters.onlyMeasured ?? false}
          onCheckedChange={(checked) =>
            onFiltersChange({ ...filters, onlyMeasured: checked || undefined })
          }
        />
        <Label htmlFor="only-measured" className="cursor-pointer text-sm">
          Medidas conhecidas
        </Label>
      </div>
    </>
  );

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label="Categorias"
      >
        <Button
          type="button"
          variant={!filters.category ? 'default' : 'outline'}
          size="sm"
          className="h-auto whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium"
          aria-pressed={!filters.category}
          onClick={() => onFiltersChange({ ...filters, category: undefined })}
        >
          Todos <span className="ml-1 opacity-80">({facetItems.length})</span>
        </Button>
        {categories.map((cat) => (
          <Button
            key={cat}
            type="button"
            variant={filters.category === cat ? 'default' : 'outline'}
            size="sm"
            className="h-auto whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium"
            aria-pressed={filters.category === cat}
            onClick={() => onFiltersChange({ ...filters, category: cat })}
          >
            {cat} <span className="ml-1 opacity-80">({categoryCounts.get(cat) ?? 0})</span>
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isMobile ? (
          <Drawer>
            <DrawerTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="gap-1.5">
                <SlidersHorizontal className="h-4 w-4" />
                Filtros{activeCount ? ` (${activeCount})` : ''}
              </Button>
            </DrawerTrigger>
            <DrawerContent className="max-h-[85vh]">
              <DrawerHeader>
                <DrawerTitle>Filtrar e ordenar</DrawerTitle>
              </DrawerHeader>
              <div className="flex flex-col items-start gap-3 overflow-y-auto px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
                {controls}
              </div>
            </DrawerContent>
          </Drawer>
        ) : (
          controls
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {shownCount} de {totalCount} produtos
        </span>
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onFiltersChange({ sort: filters.sort })}
          >
            Limpar filtros
          </Button>
        )}
      </div>
      {invalidPriceRange && (
        <p role="alert" className="text-xs text-destructive">
          O preço mínimo está maior que o máximo.
        </p>
      )}
    </div>
  );
}
