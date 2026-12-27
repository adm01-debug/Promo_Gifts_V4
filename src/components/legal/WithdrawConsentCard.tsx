import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { withdrawConsent } from '@/lib/legal/consentWithdrawal';
import { logger } from '@/lib/logger';

export function WithdrawConsentCard() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  const handleWithdraw = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await withdrawConsent(user.id);
    } catch (err) {
      logger.error('[consent] falha ao retirar o aceite', err);
      toast.error('Não foi possível retirar o aceite. Nada mudou; tente novamente.');
      setBusy(false);
      return;
    }
    toast.success('Aceite retirado. A sessão foi encerrada.');
    try {
      await signOut({ allDevices: true });
    } catch (err) {
      logger.warn('[consent] falha ao encerrar a sessão', err);
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4">
        <p className="text-sm text-muted-foreground">
          Você aceitou os{' '}
          <Link to="/termos" className="underline">
            Termos de Uso
          </Link>{' '}
          e a{' '}
          <Link to="/privacidade" className="underline">
            Política de Privacidade
          </Link>
          .
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={busy || !user} className="gap-2">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Retirar aceite
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Retirar o aceite dos termos?</AlertDialogTitle>
              <AlertDialogDescription>
                A sua sessão será encerrada em todos os aparelhos e você só volta a usar o sistema
                depois de aceitar de novo. Nada é apagado: seus dados continuam guardados.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={handleWithdraw}>Retirar e sair</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
