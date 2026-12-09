/**
 * McpViolationsPanel
 *
 * Tentativas bloqueadas ao emitir, atualizar, girar ou revogar chaves MCP
 * (tabela `mcp_access_violations`). Separa o "ruído" (validation_failed: corpo
 * inválido) dos sinais de autenticação (missing_jwt, invalid_jwt...).
 * IP e user-agent só aparecem para admin (a policy da tabela já restringe).
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  NOISE_REASON,
  VIOLATIONS_PAGE_SIZE,
  isValidUserId,
  isViolationPeriod,
  useMcpViolations,
  useMcpViolationsSummary,
  type McpViolationRow,
  type ViolationPeriod,
} from './useMcpViolations';

const REASON_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Todos os motivos' },
  { value: 'signal', label: 'Só sinais (sem ruído)' },
  { value: NOISE_REASON, label: 'Ruído: validation_failed' },
  { value: 'missing_jwt', label: 'missing_jwt' },
  { value: 'invalid_jwt', label: 'invalid_jwt' },
];

const PERIOD_OPTIONS: Array<{ value: ViolationPeriod; label: string }> = [
  { value: '24h', label: 'Últimas 24 horas' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: 'all', label: 'Todo o período' },
];

function ReasonBadge({ reason }: { reason: string }) {
  const variant = reason === NOISE_REASON ? 'outline' : 'destructive';
  return (
    <Badge variant={variant} className="text-[10px]">
      {reason}
    </Badge>
  );
}

function ViolationRow({ row }: { row: McpViolationRow }) {
  return (
    <li className="rounded-md border border-border p-3 text-xs" data-testid="mcp-violation-row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ReasonBadge reason={row.reason} />
          <Badge variant="secondary" className="text-[10px]">
            {row.source}
          </Badge>
          {row.operation && <span className="font-mono">{row.operation}</span>}
        </div>
        <span className="text-muted-foreground">
          {format(new Date(row.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-1 text-muted-foreground sm:grid-cols-2">
        <div>
          Usuário:{' '}
          <span className="font-medium text-foreground">
            {row.actor_email ?? row.user_id ?? 'sem sessão'}
          </span>
        </div>
        <div>
          Chave alvo:{' '}
          {row.key_name ? (
            <span className="text-foreground">
              {row.key_name}
              {row.key_prefix && (
                <span className="ml-1 text-muted-foreground">({row.key_prefix}…)</span>
              )}
            </span>
          ) : row.target_key_id ? (
            <span className="font-mono text-foreground">{row.target_key_id.slice(0, 8)}…</span>
          ) : (
            <span className="italic">nenhuma</span>
          )}
        </div>
      </div>
      {(row.ip_address || row.request_id) && (
        <div className="mt-1 font-mono text-[10px] text-muted-foreground">
          {row.ip_address && <>IP: {row.ip_address}</>}
          {row.request_id && <span className="ml-2">req: {row.request_id.slice(0, 8)}…</span>}
        </div>
      )}
      {row.user_agent && (
        <div className="mt-0.5 truncate text-[10px] text-muted-foreground" title={row.user_agent}>
          {row.user_agent}
        </div>
      )}
    </li>
  );
}

export function McpViolationsPanel() {
  const [reason, setReason] = useState('signal');
  const [period, setPeriod] = useState<ViolationPeriod>('7d');
  const [userInput, setUserInput] = useState('');
  const [page, setPage] = useState(0);

  const userId = isValidUserId(userInput) ? userInput.trim() : '';
  const userInvalid = userInput.trim() !== '' && !userId;

  const { data, isLoading, isFetching, error, refetch } = useMcpViolations({
    reason,
    period,
    userId,
    page,
  });
  const summary = useMcpViolationsSummary();

  const total = data?.total ?? 0;
  const rows = data?.rows ?? [];
  const lastPage = Math.max(0, Math.ceil(total / VIOLATIONS_PAGE_SIZE) - 1);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-4 w-4 text-destructive" />
          Violações de acesso às chaves MCP
        </CardTitle>
        <CardDescription>
          Tentativas bloqueadas de emitir, editar, girar ou revogar chaves. Corpo inválido (
          <code className="font-mono">validation_failed</code>) é ruído; falta ou invalidez de
          sessão são sinais de abuso e disparam o alerta ao admin.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className="flex flex-wrap gap-4 rounded-md bg-muted/40 p-3 text-xs"
          data-testid="mcp-violations-summary"
        >
          {summary.isLoading ? (
            <Skeleton className="h-4 w-64" />
          ) : summary.error ? (
            <span className="text-destructive">Resumo de 24h indisponível.</span>
          ) : summary.data ? (
            <>
              <span>
                Últimas 24h: <strong>{summary.data.total24h}</strong>
              </span>
              <span className="text-destructive">
                Sinais: <strong>{summary.data.signal24h}</strong>
              </span>
              <span className="text-muted-foreground">
                Ruído: <strong>{summary.data.noise24h}</strong>
              </span>
              {summary.data.topIps.length > 0 && (
                <span className="font-mono">
                  IPs mais frequentes:{' '}
                  {summary.data.topIps.map((i) => `${i.ip} (${i.count})`).join(', ')}
                </span>
              )}
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={reason}
            onValueChange={(v) => {
              setReason(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-[220px]" aria-label="Motivo">
              <SelectValue placeholder="Motivo" />
            </SelectTrigger>
            <SelectContent>
              {REASON_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={period}
            onValueChange={(v) => {
              if (isViolationPeriod(v)) setPeriod(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="w-[190px]" aria-label="Período">
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={userInput}
            onChange={(e) => {
              setUserInput(e.target.value);
              setPage(0);
            }}
            placeholder="UUID do usuário"
            aria-label="UUID do usuário"
            aria-invalid={userInvalid}
            className="w-[300px] font-mono text-xs"
          />
          <Button size="sm" variant="ghost" onClick={() => refetch()} aria-label="Recarregar">
            <RefreshCw className={isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
          </Button>
        </div>
        {userInvalid && (
          <p className="text-xs text-destructive">
            Informe um UUID completo para filtrar por usuário.
          </p>
        )}

        {error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar a lista de violações</AlertTitle>
            <AlertDescription className="flex items-center gap-3">
              {error instanceof Error ? error.message : 'Erro desconhecido.'}
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma violação no período com os filtros atuais.
          </p>
        ) : (
          <>
            <ScrollArea className="h-[560px] pr-3">
              <ul className="space-y-2">
                {rows.map((r) => (
                  <ViolationRow key={r.id} row={r} />
                ))}
              </ul>
            </ScrollArea>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {total} registro(s) · página {page + 1} de {lastPage + 1}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= lastPage}
                  onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
