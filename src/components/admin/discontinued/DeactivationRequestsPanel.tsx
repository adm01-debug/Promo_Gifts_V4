import { useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, Check, CheckCircle2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useApproveDeactivation,
  useDeactivationRequests,
  useRejectDeactivation,
  type DeactivationRequest,
} from '@/hooks/products/useDiscontinuedProducts';

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

export function DeactivationRequestsPanel() {
  const { data, isLoading, isError } = useDeactivationRequests('pending');
  const approve = useApproveDeactivation();
  const reject = useRejectDeactivation();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleApprove = async (req: DeactivationRequest) => {
    setBusyId(req.id);
    try {
      const res = await approve.mutateAsync({ requestId: req.id });
      if (res.ok) {
        toast.success('Produto desativado', {
          description: `${req.product_name ?? 'Produto'} saiu do catálogo.`,
        });
      } else {
        toast.error('Não foi possível aprovar', {
          description: res.hint ?? res.error ?? 'Tente novamente.',
        });
      }
    } catch (err) {
      toast.error('Erro ao aprovar', {
        description: err instanceof Error ? err.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: DeactivationRequest) => {
    setBusyId(req.id);
    try {
      const res = await reject.mutateAsync({
        requestId: req.id,
        reason: 'Rejeitado pelo administrador',
      });
      if (res.ok) {
        toast.success('Solicitação rejeitada', {
          description: `${req.product_name ?? 'Produto'} permanece ativo.`,
        });
      } else {
        toast.error('Não foi possível rejeitar', {
          description: res.hint ?? res.error ?? 'Tente novamente.',
        });
      }
    } catch (err) {
      toast.error('Erro ao rejeitar', {
        description: err instanceof Error ? err.message : 'Erro desconhecido.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card data-testid="deactivation-requests-panel">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Solicitações aguardando aprovação</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2" data-testid="deactivation-requests-loading">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <div
            className="flex items-center gap-2 text-sm text-destructive"
            data-testid="deactivation-requests-error"
          >
            <AlertCircle className="h-4 w-4" />
            Não foi possível carregar a lista de solicitações.
          </div>
        ) : !data || data.length === 0 ? (
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="deactivation-requests-empty"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Nenhuma solicitação pendente.
          </div>
        ) : (
          <ul className="divide-y">
            {data.map((req) => (
              <li
                key={req.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                data-testid="deactivation-request-row"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {req.product_name ?? req.supplier_reference ?? 'Produto'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {req.reason ?? 'sem motivo informado'} · {req.requested_by ?? 'sistema'} ·{' '}
                    {formatDateTime(req.requested_at)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    disabled={busyId === req.id}
                    onClick={() => handleReject(req)}
                    data-testid="reject-button"
                  >
                    <X className="h-3.5 w-3.5" />
                    Rejeitar
                  </Button>
                  <Button
                    size="sm"
                    className="gap-1"
                    disabled={busyId === req.id}
                    onClick={() => handleApprove(req)}
                    data-testid="approve-button"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aprovar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
