/** Gravação recusada por falta do segundo fator: pede o código e repete. */
import { useState } from 'react';
import { toast } from 'sonner';
import { TotpCodeForm } from '@/components/security/TotpCodeForm';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { isSecondFactorRefusal, toSourcedItemError } from '@/lib/sourced-item/messages';

type Action = () => Promise<void>;

export function useSecondFactorRetry() {
  const { refreshAAL } = useAuth();
  const [pending, setPending] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: Action) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (isSecondFactorRefusal(error)) setPending(() => action);
      else toast.error(toSourcedItemError(error, 'Não foi possível gravar.').message);
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <Dialog open={!!pending} onOpenChange={(open) => !open && setPending(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Verificação em duas etapas</DialogTitle>
          <DialogDescription>Confirme o segundo fator para gravar.</DialogDescription>
        </DialogHeader>
        <TotpCodeForm
          id="sourced-second-factor"
          submitLabel="Confirmar e gravar"
          onVerified={async () => {
            await refreshAAL();
            const action = pending;
            setPending(null);
            if (action) await run(action);
          }}
          secondary={
            <Button type="button" variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          }
        />
      </DialogContent>
    </Dialog>
  );

  return { busy, dialog, run };
}
