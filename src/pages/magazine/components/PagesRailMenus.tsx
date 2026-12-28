import { useRef } from 'react';
import { ArrowDown, ArrowUp, Copy, FilePlus2, MoreVertical, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type {
  Magazine,
  MagazinePage,
  MagazinePageOrder,
  MagazinePageOrderV2,
} from '@/types/magazine';
import { createStructuredPageOrder, isMagazinePageOrderV2 } from '../pagination';
import {
  canMovePage,
  definitionIdOfPage,
  duplicatePage,
  insertPage,
  isEditablePage,
  movePage,
  removePage,
  type NewPageKind,
} from '../pageOrderActions';

const LIMIT_MESSAGE = 'A revista chegou ao limite de 200 páginas estruturadas.';
const MENU_CLASS = 'pg-module w-56 rounded-lg border-border bg-popover p-1.5';
const ITEM_CLASS = 'h-9 rounded-md text-[13px]';

interface MenuProps {
  magazine: Magazine;
  onPageOrderChange: (pageOrder: MagazinePageOrder) => void;
}

function commit(
  next: MagazinePageOrderV2 | null,
  onPageOrderChange: MenuProps['onPageOrderChange'],
) {
  if (next) onPageOrderChange(next);
  else toast.error(LIMIT_MESSAGE);
}

/** Cria uma página no fim da revista, estruturando o layout automático se preciso. */
export function NewPageMenu({ magazine, onPageOrderChange }: MenuProps) {
  const create = (kind: NewPageKind) => {
    const current = isMagazinePageOrderV2(magazine.pageOrder)
      ? magazine.pageOrder
      : createStructuredPageOrder(magazine);
    commit(isMagazinePageOrderV2(current) ? insertPage(current, kind) : null, onPageOrderChange);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="mt-3 w-full rounded-md">
          <FilePlus2 className="mr-2 h-4 w-4" aria-hidden /> Nova página
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={MENU_CLASS}>
        <DropdownMenuItem className={ITEM_CLASS} onSelect={() => create('section')}>
          Seção
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM_CLASS} onSelect={() => create('institutional')}>
          Página institucional
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Menu de uma página estruturada. Páginas do layout automático não têm menu. */
export function PageActionsMenu({
  magazine,
  page,
  number,
  onPageOrderChange,
}: MenuProps & { page: MagazinePage; number: number }) {
  // O "Desfazer" do aviso precisa da ordem de agora, não a do clique em excluir.
  const latest = useRef(magazine.pageOrder);
  latest.current = magazine.pageOrder;
  const order = isMagazinePageOrderV2(magazine.pageOrder) ? magazine.pageOrder : null;
  const id = definitionIdOfPage(page.pageId);
  const definition = order?.pages.find((candidate) => candidate.id === id);
  if (!order || !definition) return null;
  const editable = isEditablePage(definition);

  const remove = () => {
    const position = order.pages.findIndex((candidate) => candidate.id === definition.id);
    const next = removePage(order, definition.id);
    if (!next) return;
    onPageOrderChange(next);
    toast.success('Página excluída.', {
      action: {
        label: 'Desfazer',
        onClick: () => {
          const current = latest.current;
          if (!isMagazinePageOrderV2(current)) return;
          if (current.pages.some((candidate) => candidate.id === definition.id)) return;
          const pages = [...current.pages];
          pages.splice(Math.min(position, pages.length - 1), 0, definition);
          commit({ version: 2, pages }, onPageOrderChange);
        },
      },
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Opções da página ${number}`}
          className="absolute right-1.5 top-1.5 h-7 w-7"
        >
          <MoreVertical className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={MENU_CLASS}>
        <DropdownMenuItem
          className={ITEM_CLASS}
          onSelect={() => commit(insertPage(order, 'section', definition.id), onPageOrderChange)}
        >
          <FilePlus2 className="mr-2 h-4 w-4" aria-hidden /> Nova seção depois
        </DropdownMenuItem>
        <DropdownMenuItem
          className={ITEM_CLASS}
          onSelect={() =>
            commit(insertPage(order, 'institutional', definition.id), onPageOrderChange)
          }
        >
          <FilePlus2 className="mr-2 h-4 w-4" aria-hidden /> Nova institucional depois
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className={ITEM_CLASS}
          disabled={!canMovePage(order, definition.id, -1)}
          onSelect={() => commit(movePage(order, definition.id, -1), onPageOrderChange)}
        >
          <ArrowUp className="mr-2 h-4 w-4" aria-hidden /> Mover para cima
        </DropdownMenuItem>
        <DropdownMenuItem
          className={ITEM_CLASS}
          disabled={!canMovePage(order, definition.id, 1)}
          onSelect={() => commit(movePage(order, definition.id, 1), onPageOrderChange)}
        >
          <ArrowDown className="mr-2 h-4 w-4" aria-hidden /> Mover para baixo
        </DropdownMenuItem>
        <DropdownMenuItem
          className={ITEM_CLASS}
          disabled={!editable}
          onSelect={() => commit(duplicatePage(order, definition.id), onPageOrderChange)}
        >
          <Copy className="mr-2 h-4 w-4" aria-hidden /> Duplicar
        </DropdownMenuItem>
        <DropdownMenuItem className={ITEM_CLASS} disabled={!editable} onSelect={remove}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden /> Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
