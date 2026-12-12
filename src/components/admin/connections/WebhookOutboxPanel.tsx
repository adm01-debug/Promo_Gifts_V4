import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Inbox, Loader2, RefreshCw, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toErrorMessage } from '@/lib/to-error-message';
import { cn } from '@/lib/utils';
import {
  OUTBOX_STATUSES,
  canRequeue,
  useRequeueWebhookOutbox,
  useWebhookOutbox,
  type OutboxStatus,
} from '@/hooks/admin/useWebhookOutbox';

const LABEL: Record<OutboxStatus, string> = {
  pending: 'Pendentes',
  processing: 'Processando',
  sent: 'Enviados',
  failed: 'Falhos',
  dead_letter: 'Mortos (dead letter)',
};

export function WebhookOutboxPanel() {
  const [status, setStatus] = useState<OutboxStatus | 'all'>('all');
  const { data, isLoading, isError, isFetching, refetch } = useWebhookOutbox(status);
  const requeue = useRequeueWebhookOutbox();

  const items = data?.items ?? [];

  const handleRequeue = (id: string) =>
    requeue.mutate(id, {
      onSuccess: (ok) =>
        ok
          ? toast.success('Evento reenfileirado')
          : toast.warning('Nada a reenfileirar: o evento já mudou de estado'),
      onError: (err) => toast.error('Falha ao reenfileirar', { description: toErrorMessage(err) }),
    });

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Inbox className="h-4 w-4" />
              Fila de saída (webhook_outbox)
            </CardTitle>
            <CardDescription>
              Eventos aguardando envio ao webhook-dispatcher. Eventos mortos podem ser
              reenfileirados.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Atualizar"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('h-3 w-3', isFetching && 'animate-spin')} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={status === 'all' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setStatus('all')}
          >
            Todos
          </Button>
          {OUTBOX_STATUSES.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={status === s ? 'default' : 'outline'}
              className="h-7 text-xs"
              onClick={() => setStatus(s)}
            >
              {LABEL[s]} ({data?.counts[s] ?? 0})
            </Button>
          ))}
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted/30" />
            ))}
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-sm text-destructive">
            Não foi possível carregar a fila. Tente atualizar.
          </p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum evento na fila.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Evento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tent.</TableHead>
                <TableHead>Criado</TableHead>
                <TableHead className="text-right">Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>
                    <Badge variant="secondary" className="text-xs">
                      {i.event}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs',
                        i.status === 'dead_letter' || i.status === 'failed'
                          ? 'border-destructive/30 bg-destructive/10 text-destructive'
                          : undefined,
                      )}
                    >
                      {i.status}
                    </Badge>
                    {i.error_message && (
                      <div
                        className="max-w-[240px] truncate text-[10px] text-muted-foreground"
                        title={i.error_message}
                      >
                        {i.error_message}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {i.attempts}/{i.max_attempts}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(i.created_at), { locale: ptBR, addSuffix: true })}
                  </TableCell>
                  <TableCell className="text-right">
                    {canRequeue(i.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        disabled={requeue.isPending && requeue.variables === i.id}
                        onClick={() => handleRequeue(i.id)}
                      >
                        {requeue.isPending && requeue.variables === i.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCw className="h-3 w-3" />
                        )}
                        Reenfileirar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
