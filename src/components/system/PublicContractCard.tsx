/**
 * PublicContractCard — smoke test do contrato público Gold↔front em /admin/status (DevRoute).
 * Mostra PASS/WARN/FAIL de cada check de fn_assert_public_contract (via RPC dev-only) e destaca no
 * topo quando custo de produto pode estar exposto ao público.
 */
import { AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  costLeakFailures,
  usePublicContract,
  type PublicContractStatus,
} from '@/hooks/admin/usePublicContract';
import { cn } from '@/lib/utils';

const STATUS_BADGE: Record<PublicContractStatus, string> = {
  PASS: 'border-success/30 bg-success/15 text-success',
  WARN: 'border-warning/30 bg-warning/15 text-warning',
  FAIL: 'border-destructive/30 bg-destructive/15 text-destructive',
};

export function PublicContractCard() {
  const { data, isLoading, isError, error, refetch, isRefetching } = usePublicContract();
  const costFailures = data ? costLeakFailures(data) : [];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5" />
            Contrato público do catálogo
          </CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
            Reverificar
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <div className="space-y-2" data-testid="public-contract-loading">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Falha ao verificar o contrato público:{' '}
              {error instanceof Error ? error.message : 'erro desconhecido'}
            </span>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              Tentar de novo
            </Button>
          </div>
        )}

        {costFailures.length > 0 && (
          <div
            role="alert"
            data-testid="public-contract-cost-alert"
            className="flex items-start gap-2 rounded-lg border border-destructive bg-destructive/15 p-3 text-sm font-semibold text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Custo de produto exposto ao público (
              {costFailures.map((c) => c.check_name).join(', ')}
              ). Corrija antes de qualquer outra coisa.
            </span>
          </div>
        )}

        {data?.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum check retornado.</p>
        )}

        {data !== undefined && data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">Check</th>
                  <th className="py-2 pr-2 font-medium">Status</th>
                  <th className="py-2 font-medium">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {data.map((check) => (
                  <tr key={check.check_name} className="border-b border-muted/40 last:border-0">
                    <td className="py-2 pr-2 font-mono text-xs">{check.check_name}</td>
                    <td className="py-2 pr-2">
                      <Badge className={STATUS_BADGE[check.status]}>{check.status}</Badge>
                    </td>
                    <td className="py-2 text-muted-foreground">{check.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
