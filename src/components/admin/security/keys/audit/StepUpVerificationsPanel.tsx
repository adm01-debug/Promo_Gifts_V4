/**
 * Verificações step-up concluídas e falhas (fonte: step_up_audit_log via
 * RPC get_step_up_audit). Fica ao lado de "Tentativas FULL bloqueadas".
 */
import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  filterStepUpVerifications,
  stepUpVerificationsToCsv,
  useStepUpVerifications,
  type StepUpVerificationRow,
} from './useStepUpVerifications';

function VerificationRow({ row }: { row: StepUpVerificationRow }) {
  return (
    <li className="rounded-md border border-border p-3 transition-colors hover:bg-muted/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            {row.event_type || '—'}
          </Badge>
          {row.action && (
            <Badge variant="secondary" className="text-xs">
              {row.action}
            </Badge>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          {format(new Date(row.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
        <div>
          <span>Usuário: </span>
          <span className="font-medium text-foreground">
            {row.actor_name ?? row.actor_email ?? row.user_id ?? '—'}
          </span>
          {row.actor_email && row.actor_name && <span className="ml-1">({row.actor_email})</span>}
        </div>
        <div className="font-mono">
          <span className="font-sans">Alvo: </span>
          <span className="text-foreground">{row.target_ref ?? '—'}</span>
        </div>
      </div>
      {(row.ip_address || row.user_agent) && (
        <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
          {row.ip_address && <span>IP: {row.ip_address}</span>}
          {row.user_agent && <span className="ml-2">· {row.user_agent}</span>}
        </div>
      )}
    </li>
  );
}

export function StepUpVerificationsPanel() {
  const { data, isLoading, isError, isFetching, refetch } = useStepUpVerifications();
  const [userQuery, setUserQuery] = useState('');
  const [eventType, setEventType] = useState('all');

  const all = useMemo(() => data ?? [], [data]);
  const eventTypes = useMemo(
    () => Array.from(new Set(all.map((r) => r.event_type).filter(Boolean))).sort(),
    [all],
  );
  const rows = useMemo(
    () => filterStepUpVerifications(all, { userQuery, eventType }),
    [all, userQuery, eventType],
  );

  const onExport = () => {
    const blob = new Blob([stepUpVerificationsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `step-up-verificacoes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card data-testid="step-up-verifications-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Verificações concluídas e falhas (step-up)
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Últimos eventos do log de step-up (desafios verificados, falhas e concessões FULL).
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Filtrar por usuário (email, nome ou UID)..."
              className="pl-9"
            />
          </div>
          <Select value={eventType} onValueChange={setEventType}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Tipo de evento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os eventos</SelectItem>
              {eventTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Recarregar verificações"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onExport}
            disabled={rows.length === 0}
            aria-label="Exportar verificações em CSV"
          >
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-2" data-testid="step-up-verifications-loading">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive">
            <AlertTitle>Não foi possível carregar a lista de verificações</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>Falha ao consultar o log de step-up.</span>
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma verificação registrada
          </p>
        ) : (
          <ScrollArea className="h-[480px] pr-3">
            <ul className="space-y-2">
              {rows.map((r) => (
                <VerificationRow key={r.id} row={r} />
              ))}
            </ul>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
