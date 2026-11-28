/**
 * KitCollaborationDialog — expõe o KitCollaborationPanel (convites + comentários)
 * num diálogo acionado pelo cabeçalho do Kit Builder.
 *
 * O painel, os hooks (useKitCollaborators/useKitComments) e as tabelas
 * kit_collaborators/kit_comments com RLS já existiam; faltava apenas um ponto de
 * entrada na UI, sem o qual a colaboração era inalcançável.
 */
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KitCollaborationPanel } from './KitCollaborationPanel';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kitId: string | undefined;
}

export function KitCollaborationDialog({ open, onOpenChange, kitId }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="kit-collaboration-dialog">
        <DialogHeader>
          <DialogTitle>Colaboração</DialogTitle>
          <DialogDescription>
            Convide pessoas para este kit e acompanhe os comentários da equipe.
          </DialogDescription>
        </DialogHeader>
        <KitCollaborationPanel kitId={kitId} />
      </DialogContent>
    </Dialog>
  );
}