/**
 * Selected Items Badges
 * Exibe os itens selecionados como badges compactos com Drag & Drop
 */

import { X, GripVertical, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';
import { VariantSelector, type VariantSelectionData } from './VariantSelector';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getKitItemLineId, type KitItem } from '@/lib/kit-builder';

interface SelectedItemsBadgesProps {
  items: KitItem[];
  onRemoveItem: (itemId: string) => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onUpdateVariant: (itemId: string, data: VariantSelectionData) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  /** Batched stock lookup — only known for already-selected items, never per catalog card. */
  stockByProduct?: Map<string, number>;
  stockByVariant?: Map<string, number>;
  kitQuantity?: number;
}

function StockBadge({
  item,
  stockByProduct,
  stockByVariant,
  kitQuantity = 1,
}: {
  item: KitItem;
  stockByProduct?: Map<string, number>;
  stockByVariant?: Map<string, number>;
  kitQuantity?: number;
}) {
  if (!stockByProduct && !stockByVariant) return null;
  const available = item.selectedVariantId
    ? stockByVariant?.get(item.selectedVariantId)
    : stockByProduct?.get(item.id);
  if (available === undefined) return null;
  const required = item.quantity * kitQuantity;
  const enough = available >= required;
  return (
    <Badge
      variant={enough ? 'secondary' : 'destructive'}
      className="px-1 py-0 text-[10px] font-normal"
    >
      {enough ? `Em estoque (${available})` : 'Indisponível'}
    </Badge>
  );
}

function SortableItemBadge({
  item,
  onRemoveItem,
  onUpdateQuantity,
  onUpdateVariant,
  onReorder,
  index,
  isFirst,
  isLast,
  stockByProduct,
  stockByVariant,
  kitQuantity,
}: {
  item: KitItem;
  onRemoveItem: (id: string) => void;
  onUpdateQuantity: (id: string, qty: number) => void;
  onUpdateVariant: (id: string, data: VariantSelectionData) => void;
  onReorder?: (from: number, to: number) => void;
  index?: number;
  isFirst: boolean;
  isLast: boolean;
  stockByProduct?: Map<string, number>;
  stockByVariant?: Map<string, number>;
  kitQuantity?: number;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: getKitItemLineId(item),
  });
  // L16 (anexo A, kit-maker linha 16): o `-` com quantidade 1 removia o item e
  // tudo o que estava configurado nele (grava??o, cor, tamanho) sem aviso. A
  // confirma??o s? aparece quando existe algo a perder al?m da pr?pria linha.
  const [removeConfirm, setRemoveConfirm] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <>
      <Badge
        ref={setNodeRef}
        style={style}
        variant="secondary"
        className="flex cursor-default items-center gap-1.5 py-1 pl-1 pr-1"
      >
        <span
          {...attributes}
          {...listeners}
          aria-label={`Reordenar ${item.name}`}
          className="cursor-grab touch-none active:cursor-grabbing"
        >
          <GripVertical className="h-3 w-3 text-muted-foreground" />
        </span>
        {/* Reordenar sem arrastar: teclado e leitor de tela nao tem DnD. */}
        {onReorder && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              aria-label={`Mover ${item.name} para antes`}
              disabled={isFirst}
              onClick={() => index !== undefined && onReorder(index, index - 1)}
            >
              <ChevronLeft className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              aria-label={`Mover ${item.name} para depois`}
              disabled={isLast}
              onClick={() => index !== undefined && onReorder(index, index + 1)}
            >
              <ChevronRight className="h-3 w-3" />
            </Button>
          </>
        )}
        <input
          data-testid="kit-item-quantity"
          type="number"
          min={1}
          value={item.quantity}
          onChange={(e) => {
            const v = parseInt(e.target.value, 10);
            if (!isNaN(v) && v >= 1) onUpdateQuantity(getKitItemLineId(item), v);
          }}
          className="w-10 rounded border border-border/40 bg-transparent px-1 text-center text-sm font-medium"
          aria-label="Quantidade"
        />
        <span className="max-w-[150px] truncate">{item.name}</span>
        <StockBadge
          item={item}
          stockByProduct={stockByProduct}
          stockByVariant={stockByVariant}
          kitQuantity={kitQuantity}
        />
        {/* A lista de variantes permitidas vem de `product_kit_components.allowed_variant_ids`;
            `products.is_replaceable` não existe no catálogo, então exigir
            `isReplaceable` escondia o seletor de cor/tamanho em todo o catálogo e o kit
            seguia para o orçamento sem variante definida. Sem restrição na composição,
            `hasVariantOptions` deixa o próprio seletor cair nas variantes do produto. */}
        {(Array.isArray(item.allowedVariantIds) && item.allowedVariantIds.length > 0) ||
        item.hasVariantOptions ? (
          <VariantSelector
            itemId={getKitItemLineId(item)}
            itemName={item.name}
            productId={item.id}
            allowedVariantIds={item.allowedVariantIds}
            selectedColor={item.selectedColor}
            selectedSize={item.selectedSize}
            onSelectVariant={onUpdateVariant}
          />
        ) : null}
        {/* Alvos de toque de 20px com espaçamento de 2px não comportam a expansão de
          `before:inset-[-12px]`: as áreas ficavam maiores que o botão e se sobrepunham
          (o clique em `-` acertava o `+`, que é renderizado depois). Mantém a área
          limitada a metade do gap em cada lado. */}
        <div className="ml-1 flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="relative h-5 w-5 before:absolute before:inset-[-1px] before:content-['']"
            onClick={() =>
              item.quantity <= 1
                ? setRemoveConfirm(true)
                : onUpdateQuantity(getKitItemLineId(item), item.quantity - 1)
            }
            aria-label="Diminuir quantidade"
          >
            -
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="relative h-5 w-5 before:absolute before:inset-[-1px] before:content-['']"
            onClick={() => onUpdateQuantity(getKitItemLineId(item), item.quantity + 1)}
            aria-label="Aumentar quantidade"
          >
            +
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fechar"
            data-testid="remove-kit-item"
            className="relative h-5 w-5 text-destructive before:absolute before:inset-[-1px] before:content-[''] hover:text-destructive"
            onClick={() => onRemoveItem(getKitItemLineId(item))}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </Badge>
      <ConfirmDialog
        open={removeConfirm}
        onOpenChange={setRemoveConfirm}
        title="Remover este item do kit?"
        description="Ele ? a ?ltima unidade desta linha. Remover apaga tamb?m o que foi configurado nela."
        confirmLabel="Remover item"
        cancelLabel="Manter no kit"
        variant="destructive"
        testId="kit-item-remove-confirm"
        impactPreview={{
          title: 'O que ser? descartado',
          items: [
            ...(item.personalization?.enabled
              ? ['Gravação configurada (técnica, área e preço)']
              : []),
            ...(item.selectedColor?.name ? [`Cor: ${item.selectedColor.name}`] : []),
            ...(item.selectedSize ? [`Tamanho: ${item.selectedSize}`] : []),
            `${item.name} ? 1 unidade`,
          ],
        }}
        onConfirm={() => {
          setRemoveConfirm(false);
          onRemoveItem(getKitItemLineId(item));
        }}
      />
    </>
  );
}

export function SelectedItemsBadges({
  items,
  onRemoveItem,
  onUpdateQuantity,
  onUpdateVariant,
  onReorder,
  stockByProduct,
  stockByVariant,
  kitQuantity,
}: SelectedItemsBadgesProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (items.length === 0) return null;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !onReorder) return;
    const oldIndex = items.findIndex((item) => getKitItemLineId(item) === active.id);
    const newIndex = items.findIndex((item) => getKitItemLineId(item) === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onReorder(oldIndex, newIndex);
    }
  };

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium text-muted-foreground">
        Itens no Kit ({items.length}){' '}
        {onReorder && <span className="text-xs">— arraste para reordenar</span>}
      </h4>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={items.map((item) => getKitItemLineId(item))}
          strategy={horizontalListSortingStrategy}
        >
          <div className="flex flex-wrap gap-2">
            {items.map((item, index) => (
              <SortableItemBadge
                key={getKitItemLineId(item)}
                item={item}
                onReorder={onReorder}
                index={index}
                isFirst={index === 0}
                isLast={index === items.length - 1}
                onRemoveItem={onRemoveItem}
                onUpdateQuantity={onUpdateQuantity}
                onUpdateVariant={onUpdateVariant}
                stockByProduct={stockByProduct}
                stockByVariant={stockByVariant}
                kitQuantity={kitQuantity}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
