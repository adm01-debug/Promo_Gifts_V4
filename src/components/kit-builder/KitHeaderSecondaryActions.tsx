/**
 * Ações secundárias do cabeçalho (biblioteca, colaboração e template). No celular
 * viram um menu "Mais ações" para o cabeçalho caber na tela.
 */
import { Library, Loader2, MoreHorizontal, Sparkles, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/ui/use-mobile';

interface KitHeaderSecondaryActionsProps {
  onOpenLibrary: () => void;
  /** Ausente enquanto o kit não foi salvo. */
  onOpenCollaboration?: () => void;
  /** Só para quem pode gravar modelos do sistema. */
  onSaveTemplate?: () => void;
  isSavingTemplate: boolean;
  editingTemplate: boolean;
}

export function KitHeaderSecondaryActions({
  onOpenLibrary,
  onOpenCollaboration,
  onSaveTemplate,
  isSavingTemplate,
  editingTemplate,
}: KitHeaderSecondaryActionsProps) {
  const isMobile = useIsMobile();
  const templateLabel = editingTemplate ? 'Atualizar template' : 'Salvar como template';

  if (isMobile) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label="Mais ações do kit">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onOpenLibrary}>
            <Library className="mr-2 h-4 w-4" /> Biblioteca de kits
          </DropdownMenuItem>
          {onOpenCollaboration && (
            <DropdownMenuItem onSelect={onOpenCollaboration}>
              <Users className="mr-2 h-4 w-4" /> Colaboração
            </DropdownMenuItem>
          )}
          {onSaveTemplate && (
            <DropdownMenuItem onSelect={onSaveTemplate} disabled={isSavingTemplate}>
              <Sparkles className="mr-2 h-4 w-4" /> {templateLabel}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenLibrary}
            className="gap-2"
            aria-label="Abrir biblioteca de kits"
          >
            <Library className="h-4 w-4" />
            <span className="hidden md:inline">Biblioteca</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Abrir biblioteca de kits</TooltipContent>
      </Tooltip>

      {onOpenCollaboration && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenCollaboration}
              className="gap-2"
              aria-label="Abrir colaboração do kit"
              data-testid="kit-collaboration-trigger"
            >
              <Users className="h-4 w-4" />
              <span className="hidden md:inline">Colaboração</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Convidar colaboradores e ver comentários</TooltipContent>
        </Tooltip>
      )}

      {onSaveTemplate && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              onClick={onSaveTemplate}
              disabled={isSavingTemplate}
              className="gap-2 border-primary/40 text-primary hover:bg-primary/10"
              aria-label="Salvar como template do sistema"
            >
              {isSavingTemplate ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span className="hidden md:inline">{templateLabel}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {editingTemplate
              ? 'Atualizar template do sistema'
              : 'Salvar este kit como template do sistema (admin)'}
          </TooltipContent>
        </Tooltip>
      )}
    </TooltipProvider>
  );
}
