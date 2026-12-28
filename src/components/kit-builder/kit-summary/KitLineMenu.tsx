/** Menu de ações de uma linha da composição do kit. */
import { ArrowLeftRight, MoreVertical, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface KitLineMenuProps {
  itemName: string;
  onAdjust?: () => void;
  onReplace?: () => void;
  onRemove?: () => void;
}

export function KitLineMenu({ itemName, onAdjust, onReplace, onRemove }: KitLineMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label={`Ações de ${itemName}`}
        >
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onAdjust && (
          <DropdownMenuItem onSelect={onAdjust}>
            <SlidersHorizontal className="mr-2 h-4 w-4" /> Ajustar quantidade
          </DropdownMenuItem>
        )}
        {onReplace && (
          <DropdownMenuItem onSelect={onReplace}>
            <ArrowLeftRight className="mr-2 h-4 w-4" /> Trocar item
          </DropdownMenuItem>
        )}
        {onRemove && (
          <DropdownMenuItem onSelect={onRemove} className="text-destructive">
            <Trash2 className="mr-2 h-4 w-4" /> Remover do kit
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
