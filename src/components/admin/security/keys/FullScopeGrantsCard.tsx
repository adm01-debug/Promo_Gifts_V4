/**
 * FullScopeGrantsCard
 *
 * "Quem pode emitir acesso MCP total": lista de `mcp_full_grantors` (usuário, concedido por,
 * motivo, data). Visível só para o papel dev, o único que a policy de leitura da tabela
 * deixa consultar. Somente leitura: conceder/revogar segue pelo banco (service_role).
 */
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCanGrantMcpFull } from './useCanGrantMcpFull';
import { useFullScopeGrants } from './useFullScopeGrants';

export function FullScopeGrantsCard() {
  const { canGrant: isDev, loading: roleLoading } = useCanGrantMcpFull();
  const { data, isLoading, error, refetch } = useFullScopeGrants(isDev);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Quem pode emitir acesso MCP total
        </CardTitle>
        <CardDescription>
          Usuários autorizados a emitir, girar e editar chaves com escopo total (
          <code className="font-mono">*</code>). Chaves já emitidas não dependem desta lista.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {roleLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : !isDev ? (
          <p
            className="flex items-center gap-2 py-6 text-sm text-muted-foreground"
            data-testid="full-scope-grants-restricted"
          >
            <Lock className="h-4 w-4" />
            Só o papel dev pode ver esta lista.
          </p>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar a lista</AlertTitle>
            <AlertDescription className="flex items-center gap-3">
              {error instanceof Error ? error.message : 'Erro desconhecido.'}
              <Button size="sm" variant="outline" onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : !data || data.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum concedente cadastrado: ninguém está autorizado a emitir chaves de acesso total.
          </p>
        ) : (
          <ul className="space-y-2" data-testid="full-scope-grants-list">
            {data.map((g) => (
              <li key={g.user_id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{g.user_email ?? g.user_id}</span>
                  {g.granted_at && (
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(g.granted_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Concedido por: {g.granted_by_email ?? g.granted_by ?? 'sistema'}
                </div>
                {g.reason && <div className="mt-1 text-xs italic">“{g.reason}”</div>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
