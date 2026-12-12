import { Ban } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { canCancelQuoteStatus, useCancelQuote } from '@/hooks/quotes/useQuoteLifecycle';

/** Item "Cancelar orçamento" do menu de ações; some quando o status não permite. */
export function QuoteCancelMenuItem({
  status,
  onRequest,
}: {
  status: string | null | undefined;
  onRequest: () => void;
}) {
  if (!canCancelQuoteStatus(status)) return null;
  return (
    <DropdownMenuItem
      onSelect={(e) => {
        e.preventDefault();
        onRequest();
      }}
      data-testid="quote-actions-cancel"
    >
      <Ban className="mr-2 h-4 w-4" /> Cancelar orçamento
    </DropdownMenuItem>
  );
}

interface QuoteCancelDialogProps {
  quoteId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chamado depois que o banco confirmou o cancelamento. */
  onCancelled?: () => void;
}

/**
 * Cancela o orçamento (RPC `soft_delete_quote`): o registro e o histórico ficam,
 * só o status vira 'cancelled'. Diferente de "Excluir", não apaga dado.
 */
export function QuoteCancelDialog({
  quoteId,
  open,
  onOpenChange,
  onCancelled,
}: QuoteCancelDialogProps) {
  const cancel = useCancelQuote();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      variant="warning"
      title="Cancelar orçamento?"
      description="O orçamento fica como 'Cancelado' e continua no histórico. Não dá para reabrir depois."
      confirmLabel="Cancelar orçamento"
      cancelLabel="Voltar"
      loading={cancel.isPending}
      onConfirm={async () => {
        if (!quoteId) return;
        try {
          await cancel.mutateAsync(quoteId);
          onCancelled?.();
        } catch {
          /* toast de erro já emitido pelo hook */
        }
      }}
      testId="quote-cancel-dialog"
    />
  );
}
