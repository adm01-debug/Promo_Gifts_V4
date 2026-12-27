import { Suspense, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { KnownDevicesManager } from '@/components/auth/KnownDevicesManager';
import { TotpCodeForm } from '@/components/security/TotpCodeForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { logger } from '@/lib/logger';

const MfaEnrollmentDialog = lazyWithRetry(() =>
  import('@/components/security/MfaEnrollmentDialog').then((m) => ({
    default: m.MfaEnrollmentDialog,
  })),
);

function SecondFactorCard() {
  const { hasMFA, isSupervisorOrAbove, rolesLoaded, refreshAAL } = useAuth();
  const [enrolling, setEnrolling] = useState(false);
  const [disabling, setDisabling] = useState(false);

  const disable = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    const factors = data?.totp?.filter((f) => f.status === 'verified') ?? [];
    let failed = Boolean(error);
    for (const factor of factors) {
      const result = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (result.error) failed = true;
    }
    if (failed) {
      logger.error('[ProfileSecurityCard] falha ao desligar o segundo fator', error);
      toast.error('Não foi possível desligar o segundo fator. Tente novamente.');
    } else {
      toast.success('Segundo fator desligado.');
      setDisabling(false);
    }
    await supabase.auth.refreshSession();
    await refreshAAL();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <ShieldCheck className="h-5 w-5 text-primary" /> Verificação em duas etapas
        </CardTitle>
        <CardDescription>
          Além da senha, um código do aplicativo autenticador no seu celular.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm font-medium">
          {hasMFA ? 'Ativada' : 'Desativada'}
        </p>
        {!hasMFA ? (
          <Button onClick={() => setEnrolling(true)}>Ativar</Button>
        ) : !rolesLoaded ? null : isSupervisorOrAbove ? (
          <p className="text-sm text-muted-foreground">
            Obrigatória para o seu perfil: não pode ser desligada.
          </p>
        ) : (
          <Button variant="outline" onClick={() => setDisabling(true)}>
            Desativar
          </Button>
        )}
      </CardContent>

      {enrolling && (
        <Suspense fallback={null}>
          <MfaEnrollmentDialog open onOpenChange={setEnrolling} redirectTo="/perfil" />
        </Suspense>
      )}

      <Dialog open={disabling} onOpenChange={setDisabling}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Desativar a verificação em duas etapas</DialogTitle>
            <DialogDescription>
              A entrada passa a pedir só a senha. Confirme com o código atual.
            </DialogDescription>
          </DialogHeader>
          <TotpCodeForm
            id="second-factor-disable-code"
            submitLabel="Desativar"
            onVerified={disable}
            secondary={
              <Button type="button" variant="ghost" onClick={() => setDisabling(false)}>
                Cancelar
              </Button>
            }
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** Segurança da própria conta: segundo fator e aparelhos com acesso. */
export function ProfileSecurityCard() {
  return (
    <section aria-label="Segurança da conta" className="space-y-4">
      <SecondFactorCard />
      <KnownDevicesManager />
    </section>
  );
}
