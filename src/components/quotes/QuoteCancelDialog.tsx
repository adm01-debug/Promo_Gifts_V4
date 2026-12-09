import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useCancelQuote } from '@/hooks/quotes/useQuoteLifecycle';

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
