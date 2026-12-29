import { Activity, Lock } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function OptInEmpty() {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <Activity className="h-8 w-8 text-muted-foreground" />
        <p className="font-semibold">Motor EMA desativado</p>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Ative a feature flag <code>useEmaRupture</code> para acessar o painel preditivo.
        </p>
      </CardContent>
    </Card>
  );
}

/** O banco ainda só entrega o aviso a supervisor ou acima: dizer isso, não "nada em risco". */
export function RuptureRestricted() {
  return (
    <div role="status" className="flex flex-col items-center gap-2 py-10 text-center text-sm">
      <Lock className="h-5 w-5 text-muted-foreground" />
      <p className="font-medium">O aviso de produto acabando ainda é restrito a supervisores.</p>
      <p className="text-muted-foreground">
        Enquanto o acesso não é liberado, consulte o estoque do produto na tabela acima.
      </p>
    </div>
  );
}
