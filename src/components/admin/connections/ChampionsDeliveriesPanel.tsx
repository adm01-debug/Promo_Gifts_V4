import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { RefreshCw, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  CHAMPIONS_PAGE_SIZE,
  CHAMPIONS_STATS_WINDOW_HOURS,
  useChampionsDeliveries,
  isChampionsStatusFilter,
  type ChampionsStatusFilter,
} from '@/hooks/admin/useChampionsDeliveries';

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  delivered: 'Entregue',
  failed: 'Falhou',
  timeout: 'Tempo esgotado',
};

const STATUS_CLASS: Record<string, string> = {
  delivered: 'border-success/30 bg-success/10 text-success',
  failed: 'border-destructive/30 bg-destructive/10 text-destructive',
  timeout: 'border-destructive/30 bg-destructive/10 text-destructive',
  pending: 'border-warning/30 bg-warning/10 text-warning',
};

export function ChampionsDeliveriesPanel() {
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<ChampionsStatusFilter>('all');
  const { list, stats } = useChampionsDeliveries(page, status);

  const rows = list.data?.rows ?? [];
  const total = list.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / CHAMPIONS_PAGE_SIZE));
  const s = stats.data;

  const kpis: Array<{ label: string; value: string }> = [
    { label: `Disparos (${CHAMPIONS_STATS_WINDOW_HOURS}h)`, value: s ? String(s.total) : '—' },
    {
      label: 'Taxa de sucesso',
      value: typeof s?.successRatePct === 'number' ? `${s.successRatePct}%` : '—',
    },
    { label: 'Falhas / timeout', value: s ? String(s.failed + s.timeouts) : '—' },
    {
      label: 'Duração média / máx.',
      value:
        typeof s?.avgDurationMs === 'number' ? `${s.avgDurationMs} / ${s.maxDurationMs} ms` : '—',
    },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4" />
              Entregas ao Champions
            </CardTitle>
            <CardDescription>
              Cada mudança de status de orçamento enviada ao Champions V2 e o resultado do envio.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={status}
              onValueChange={(v) => {
                if (!isChampionsStatusFilter(v)) return;
                setStatus(v);
                setStatus(v as ChampionsStatusFilter);
                setPage(0);
              }}
            >
              <SelectTrigger className="h-8 w-40 text-xs" aria-label="Filtrar por status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="delivered">Entregues</SelectItem>
                <SelectItem value="failed">Falhas</SelectItem>
                <SelectItem value="timeout">Tempo esgotado</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Atualizar"
              onClick={() => {
                list.refetch();
                stats.refetch();
              }}
              disabled={list.isFetching}
            >
              <RefreshCw className={cn('h-3 w-3', list.isFetching && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-lg border p-3">
              <p className="text-[11px] text-muted-foreground">{k.label}</p>
              <p className="text-lg font-semibold">{stats.isLoading ? '…' : k.value}</p>
            </div>
          ))}
        </div>
        {stats.isError && (
          <p className="text-xs text-destructive">Não foi possível calcular os indicadores.</p>
        )}

        {list.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-muted/30" />
            ))}
          </div>
        ) : list.isError ? (
          <p className="py-6 text-center text-sm text-destructive">
            Não foi possível obter a lista de entregas. Tente atualizar.
            Não foi possível carregar as entregas. Tente atualizar.
          </p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma entrega registrada.
          </p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Evento</TableHead>
                  <TableHead>Orçamento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>HTTP</TableHead>
                  <TableHead>Duração</TableHead>
                  <TableHead>Quando</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {r.trigger_event}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.quote_id ? (
                        <Link
                          to={`/orcamentos/${r.quote_id}`}
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          {r.quote_status ?? 'abrir'}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn('text-xs', STATUS_CLASS[r.delivery_status])}
                      >
                        {STATUS_LABEL[r.delivery_status] ?? r.delivery_status}
                      </Badge>
                      {r.error_message && (
                        <div
                          className="max-w-[220px] truncate text-[10px] text-muted-foreground"
                          title={r.error_message}
                        >
                          {r.error_message}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.http_status ?? '—'}</TableCell>
                    <TableCell className="text-xs">
                      {typeof r.duration_ms === 'number' ? `${Math.round(r.duration_ms)} ms` : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(r.fired_at), { locale: ptBR, addSuffix: true })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Página {page + 1} de {totalPages}
                </span>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={page === 0}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
