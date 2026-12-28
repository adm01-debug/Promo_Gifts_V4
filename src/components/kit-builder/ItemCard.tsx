import { formatKitLinePrice } from '@/lib/kit-builder/pricing-availability';
/**
 * Item Card
 * Card individual para exibir um item disponível no kit
 */

import { Plus, Check, X, Package, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { FavoriteToggleButton } from './FavoriteToggleButton';
import {
  formatVolume,
  formatDimensions,
  type KitItem,
  type CompatibilityResult,
} from '@/lib/kit-builder';

interface ItemCardProps {
  item: KitItem & { compatibility: CompatibilityResult | null };
  isSelected: boolean;
  selectedItem?: KitItem;
  boxSelected: boolean;
  onAdd: (item: KitItem) => void;
  onRemove: (item: KitItem) => void;
  /** Grid = rich card with top image. List = compact single-line row. */
  view?: 'grid' | 'list';
}

/** Up to 3 short, catalog-derived attributes — never invented. */
function getItemAttributes(item: KitItem): string[] {
  const attributes: string[] = [];
  if (item.material) attributes.push(item.material);
  if (!isDimensionsUnverified(item)) {
    attributes.push(formatDimensions(item.width, item.height, item.depth));
  } else if (item.dimensionsKnown === false) {
    // Medida estimada pela UI não pode virar "L × A × P cm" — parece catálogo
    // e não é. O rótulo abaixo é o único sinal que separa os dois casos na tela.
    attributes.push('Medidas a confirmar');
  }
  if (item.category) attributes.push(item.category);
  return attributes.slice(0, 3);
}

/**
 * Verdadeiro quando o card não tem as três medidas de catálogo. Vale para a
 * estimativa da UI (`dimensionsKnown === false`) e para item sem medida alguma.
 * O atributo `data-dimensions-known` exposto no card deriva daqui.
 */
export function isDimensionsUnverified(item: KitItem): boolean {
  return (
    item.dimensionsKnown === false || !(item.width > 0 && item.height > 0 && item.depth > 0)
  );
}

/** Código do produto: é por ele que o vendedor confere com o fornecedor. */
function SkuLine({ sku }: { sku: string }) {
  return <p className="truncate font-mono text-[11px] text-muted-foreground">{sku}</p>;
}

/**
 * `undefined` (catálogo carregando o agregado de estoque, etapa 13),
 * `null` (produto não encontrado nas variantes — desconhecido) e `0`
 * (soma de variantes ativas é zero) nunca podem virar o mesmo texto.
 */
export function StockBadge({ stock }: { stock: number | null | undefined }) {
  if (stock === undefined) {
    return (
      <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        Verificando estoque
      </Badge>
    );
  }
  if (stock === null) {
    return (
      <Badge variant="outline" className="text-[10px] text-muted-foreground">
        Estoque desconhecido
      </Badge>
    );
  }
  if (stock === 0) {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Sem estoque
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="bg-primary/10 text-[10px] text-primary">
      Em estoque ({stock})
    </Badge>
  );
}

function CompatibilityBadge({
  item,
}: {
  item: KitItem & { compatibility: CompatibilityResult | null };
}) {
  const fits = item.compatibility?.fits !== false;
  const compatibilityPending = item.compatibility?.confidence !== 'verified';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant={fits && !compatibilityPending ? 'secondary' : 'destructive'}
          className={cn(
            'text-xs',
            fits &&
              !compatibilityPending &&
              'bg-primary/10 text-primary hover:bg-primary/20 dark:text-primary',
            compatibilityPending &&
              'border-warning/30 bg-warning/10 text-warning hover:bg-warning/15',
          )}
        >
          {compatibilityPending ? (
            <>
              <Package className="mr-1 h-3 w-3" />
              PENDENTE
            </>
          ) : fits ? (
            <>
              <Check className="mr-1 h-3 w-3" />
              COMPATÍVEL
            </>
          ) : (
            <>
              <X className="mr-1 h-3 w-3" />
              NÃO CABE
            </>
          )}
        </Badge>
      </TooltipTrigger>
      {item.compatibility?.reason && (compatibilityPending || !fits) && (
        <TooltipContent>
          <p className="max-w-[200px]">{item.compatibility.reason}</p>
        </TooltipContent>
      )}
    </Tooltip>
  );
}

function AddButton({
  isSelected,
  cantFit,
  selectedItem,
  item,
  onAdd,
  onRemove,
}: {
  isSelected: boolean;
  cantFit: boolean;
  selectedItem?: KitItem;
  item: KitItem;
  onAdd: (item: KitItem) => void;
  onRemove: (item: KitItem) => void;
}) {
  if (isSelected) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="ml-auto shrink-0 focus-visible:ring-2 focus-visible:ring-primary/60"
        aria-label={`Adicionado: remover ${item.name} do kit`}
        onClick={(e) => {
          e.stopPropagation();
          if (selectedItem) onRemove(selectedItem);
        }}
      >
        <Check className="mr-1 h-3 w-3 text-success" />
        <span className="group-focus-within:hidden group-hover:hidden">Adicionado</span>
        <span className="hidden group-focus-within:inline group-hover:inline">Remover</span>
      </Button>
    );
  }
  return (
    <Button
      variant="default"
      size="sm"
      className="ml-auto shrink-0 opacity-90 transition-opacity focus-visible:ring-2 focus-visible:ring-primary/60 group-hover:opacity-100"
      disabled={cantFit}
      onClick={(e) => {
        e.stopPropagation();
        onAdd(item);
      }}
    >
      <Plus className="mr-1 h-3 w-3" />
      Adicionar
    </Button>
  );
}

export function ItemCard({
  item,
  isSelected,
  selectedItem,
  boxSelected,
  onAdd,
  onRemove,
  view = 'grid',
}: ItemCardProps) {
  const fits = item.compatibility?.fits !== false;
  const cantFit = boxSelected && !fits;
  const attributes = getItemAttributes(item);
  const dimensionsUnverified = isDimensionsUnverified(item);

  if (view === 'list') {
    return (
      <Card
        data-testid="item-option"
        data-dimensions-known={dimensionsUnverified ? 'false' : 'true'}
        onClick={() => !cantFit && onAdd(item)}
        className={cn(
          'group rounded-xl transition-all duration-200',
          'border-border/50 focus-within:ring-2 focus-within:ring-primary/60',
          isSelected && 'bg-primary/5 ring-2 ring-primary',
          cantFit && 'cursor-not-allowed opacity-60',
          !cantFit && !isSelected && 'cursor-pointer hover:border-primary/40 hover:bg-card',
        )}
      >
        <CardContent className="flex flex-wrap items-center gap-3 p-2.5 sm:flex-nowrap">
          <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-md bg-secondary">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Package className="h-5 w-5 text-muted-foreground" />
              </div>
            )}
          </div>
          <div className="min-w-[60%] flex-1 sm:min-w-0">
            <h4 className="truncate text-sm font-medium">{item.name}</h4>
            {item.sku && <SkuLine sku={item.sku} />}
            {attributes.length > 0 && (
              <p className="truncate text-xs text-muted-foreground">{attributes.join(' · ')}</p>
            )}
          </div>
          <div className="shrink-0">
            <StockBadge stock={item.stock} />
          </div>
          <span className="shrink-0 text-sm font-semibold text-primary">
            {formatKitLinePrice(item)}
          </span>
          {boxSelected && <CompatibilityBadge item={item} />}
          <FavoriteToggleButton
            productId={item.id}
            productName={item.name}
            price={item.priceKnown === false ? undefined : item.price}
          />
          <AddButton
            isSelected={isSelected}
            cantFit={cantFit}
            selectedItem={selectedItem}
            item={item}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      data-testid="item-option"
      data-dimensions-known={dimensionsUnverified ? 'false' : 'true'}
      onClick={() => !cantFit && onAdd(item)}
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl transition-all duration-200 will-change-transform',
        'border-border/50 focus-within:ring-2 focus-within:ring-primary/60',
        isSelected &&
          'bg-primary/5 shadow-[0_4px_20px_-6px_hsl(var(--primary)/0.35)] ring-2 ring-primary',
        cantFit && 'cursor-not-allowed opacity-60',
        !cantFit &&
          !isSelected &&
          'cursor-pointer hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card hover:shadow-lg',
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="h-10 w-10 text-muted-foreground" />
          </div>
        )}
        <FavoriteToggleButton
          productId={item.id}
          productName={item.name}
          price={item.priceKnown === false ? undefined : item.price}
          className="absolute right-1.5 top-1.5 bg-background/80 backdrop-blur-sm hover:bg-background"
        />
      </div>
      <CardContent className="flex flex-1 flex-col p-3">
        <h4 className="truncate text-sm font-medium">{item.name}</h4>
        {item.sku && <SkuLine sku={item.sku} />}
        {attributes.length > 0 && (
          <p className="truncate text-xs text-muted-foreground">{attributes.join(' · ')}</p>
        )}
        <div className="mt-1 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{formatVolume(item.volume)}</span>
          <span className="text-sm font-semibold text-primary">{formatKitLinePrice(item)}</span>
        </div>
        <div className="mt-1">
          <StockBadge stock={item.stock} />
        </div>

        <div className="mt-2 flex items-center justify-between border-t pt-2">
          {boxSelected && <CompatibilityBadge item={item} />}
          <AddButton
            isSelected={isSelected}
            cantFit={cantFit}
            selectedItem={selectedItem}
            item={item}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        </div>
      </CardContent>
    </Card>
  );
}
