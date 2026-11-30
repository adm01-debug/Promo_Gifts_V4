/**
 * KitCollaborationDialog — expõe num diálogo acionado pelo cabeçalho do Kit Builder
 * duas features que já existiam no backend mas não tinham ponto de entrada na UI:
 *   - KitCollaborationPanel (convites + comentários; kit_collaborators/kit_comments)
 *   - KitVariantsManager (variantes P/M/G; kit_variants)
 */
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KitCollaborationPanel } from './KitCollaborationPanel';
import { KitVariantsManager } from './KitVariantsManager';
import type { KitState } from '@/lib/kit-builder';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kitId: string | undefined;
  kitState: KitState | undefined;
  kitQuantity: number | undefined;
}

export function KitCollaborationDialog({
  open,
  onOpenChange,
  kitId,
  kitState,
  kitQuantity,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto" data-testid="kit-collaboration-dialog">
        <DialogHeader>
          <DialogTitle>Colaboração</DialogTitle>
          <DialogDescription>
            Convide pessoas para este kit, acompanhe os comentários e compare variantes (P/M/G).
          </DialogDescription>
        </DialogHeader>
        <KitCollaborationPanel kitId={kitId} />
        {kitState && kitQuantity !== undefined && (
          <KitVariantsManager
            kitMasterId={kitId}
            currentState={kitState}
            currentQuantity={kitQuantity}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}