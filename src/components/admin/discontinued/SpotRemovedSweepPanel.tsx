import { useState } from 'react';
import { toast } from 'sonner';
import { AlertCircle, CloudOff, RefreshCw, Undo2 } from 'lucide-react';
import { sanitizeError } from '@/lib/security/sanitize-error';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  sweepAbortMessage,
  useSpotRemovedList,
  useSpotRemovedRevert,
  useSpotRemovedSweep,
  type SpotSweepResult,
} from '@/hooks/admin/useSpotRemovedSweep';

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

export function SpotRemovedSweepPanel() {
  const list = useSpotRemovedList();
  const sweep = useSpotRemovedSweep();
  const revert = useSpotRemovedRevert();
  const [simulation, setSimulation] = useState<SpotSweepResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const canApply =
    !!simulation && !simulation.aborted && simulation.to_remove + simulation.to_restore > 0;

  const runSimulation = async () => {
    try {
      setSimulation(await sweep.mutateAsync({ dryRun: true }));
    } catch (err) {
      setSimulation(null);
      toast.error('Erro ao simular a varredura', { description: sanitizeError(err) });
    }
  };

  const applySweep = async () => {
    setConfirmOpen(false);
    try {
      const res = await sweep.mutateAsync({ dryRun: false });
      setSimulation(null);
      if (res.aborted) {
        toast.error('Varredura abortada', { description: sweepAbortMessage(res) });
      } else {
        toast.success('Varredura aplicada', {
          description: `${res.applied_remove} variante(s) marcada(s) como removida(s); ${res.applied_restore} reativada(s).`,
        });
      }
    } catch (err) {
      toast.error('Erro ao aplicar a varredura', { description: sanitizeError(err) });
    }
  };

  const revertItem = async (id: string, sku: string | null) => {
    try {
      await revert.mutateAsync([id]);
      toast.success('Marca desfeita', { description: `${sku ?? 'Variante'} voltou ao catálogo.` });
    } catch (err) {
      toast.error('Erro ao reverter', { description: sanitizeError(err) });
    }
  };

  return (
    <Card data-testid="spot-removed-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CloudOff className="h-4 w-4" />
          Removidos da SPOT
          {list.data && list.data.total > 0 && <Badge variant="secondary">{list.data.total}</Badge>}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Variantes que a SPOT deixou de enviar saem do orçamento e da disponibilidade. Simule antes
          de aplicar: a varredura só roda se a sincronização estiver completa.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={runSimulation} disabled={sweep.isPending}>
            <RefreshCw className={`mr-2 h-4 w-4 ${sweep.isPending ? 'animate-spin' : ''}`} />
            Simular varredura
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={!canApply || sweep.isPending}>
            Aplicar
          </Button>
        </div>

        {simulation && simulation.aborted && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {sweepAbortMessage(simulation)}
          </div>
        )}

        {simulation && !simulation.aborted && (
          <div className="rounded-lg border p-3 text-sm" data-testid="spot-sweep-simulation">
            <p>
              <span className="font-medium">{simulation.to_remove.toLocaleString('pt-BR')}</span>{' '}
              variante(s) seriam marcadas como removidas e{' '}
              <span className="font-medium">{simulation.to_restore.toLocaleString('pt-BR')}</span>{' '}
              reativadas ({simulation.seen.toLocaleString('pt-BR')} de{' '}
              {simulation.known_active.toLocaleString('pt-BR')} vistas nas últimas{' '}
              {simulation.window_hours} h).
            </p>
            {(simulation.sample_remove?.length ?? 0) > 0 && (
              <p className="mt-1 break-words text-xs text-muted-foreground">
                Amostra: {simulation.sample_remove?.join(', ')}
              </p>
            )}
            {!canApply && <p className="mt-1 text-xs text-muted-foreground">Nada a aplicar.</p>}
          </div>
        )}

        {list.isLoading && (
          <div className="space-y-2" data-testid="spot-removed-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        )}

        {list.isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <span>Falha ao ler os removidos: {list.error.message}</span>
            <Button variant="outline" size="sm" onClick={() => list.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {list.data?.items.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma variante marcada como removida.</p>
        )}

        {list.data && list.data.items.length > 0 && (
          <ul className="divide-y text-sm" data-testid="spot-removed-list">
            {list.data.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {item.product_name ?? 'Produto não encontrado'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.supplier_sku ?? '—'}
                    {item.variant_sku ? ` · ${item.variant_sku}` : ''} · removido em{' '}
                    {formatDateTime(item.removed_at)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={revert.isPending}
                  onClick={() => revertItem(item.id, item.supplier_sku)}
                >
                  <Undo2 className="mr-1 h-3.5 w-3.5" />
                  Reverter
                </Button>
              </li>
            ))}
          </ul>
        )}
        {list.data && list.data.total > list.data.items.length && (
          <p className="text-xs text-muted-foreground">
            Mostrando {list.data.items.length} de {list.data.total.toLocaleString('pt-BR')}.
          </p>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aplicar a varredura da SPOT?</AlertDialogTitle>
            <AlertDialogDescription>
              {simulation
                ? `${simulation.to_remove.toLocaleString('pt-BR')} variante(s) vão sair do orçamento e da disponibilidade. Dá para reverter item a item. Produtos não são desativados por aqui.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={applySweep}>Aplicar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
