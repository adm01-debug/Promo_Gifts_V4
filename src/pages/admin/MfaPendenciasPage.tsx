/**
 * MfaPendenciasPage — quem ainda opera sem AAL2.
 *
 * Lê `public.v_mfa_pendencias` (criada na migration 20261226103000). A view
 * lista todo usuário supervisor+ sem fator MFA verificado; `tem_excecao`
 * diz quem está na `mfa_exemptions` e portanto ainda passa pela trava.
 *
 * Quando esta tela fica vazia, `require_mfa_for_role()` não tem a quem
 * perdoar e o AAL2 vale para todos os supervisores.
 */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { PageSEO } from '@/components/seo/PageSEO';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { EmptyState } from '@/components/common/EmptyState';
import { ShieldCheck, ShieldAlert, ArrowLeft, RefreshCw } from 'lucide-react';

interface PendenciaRow {
  user_id: string | null;
  roles: string[] | null;
  tem_excecao: boolean | null;
  granted_at: string | null;
  reason: string | null;
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—';

export default function MfaPendenciasPage() {
  const { data, isLoading, isFetching, refetch, error } = useQuery({
    queryKey: ['mfa-pendencias'],
    queryFn: async (): Promise<PendenciaRow[]> => {
      const res = await supabase
        .from('v_mfa_pendencias')
        .select('user_id, roles, tem_excecao, granted_at, reason')
        .order('user_id');
      if (res.error) throw res.error;
      return res.data ?? [];
    },
    staleTime: 60_000,
  });

  const semExcecao = (data ?? []).filter((r) => !r.tem_excecao).length;
  const comExcecao = (data ?? []).filter((r) => r.tem_excecao).length;

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4">
      <PageSEO
        title="Pendências de MFA"
        description="Supervisores sem autenticação em dois fatores"
        noIndex
      />

      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon" aria-label="Voltar">
            <Link to="/admin/usuarios">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-semibold">Pendências de MFA</h1>
            <p className="text-sm text-muted-foreground">
              Supervisores, gerentes e admins que ainda não cadastraram autenticação em dois
              fatores.
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
          Atualizar
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Não foi possível carregar</AlertTitle>
<<<<<<< HEAD
          <AlertDescription>
            {error.message}. Se a mensagem citar permissão, a migration 20261226090000 ainda não foi
            aplicada neste ambiente.
          </AlertDescription>
=======
          <AlertDescription>{sanitizeError(error)}</AlertDescription>
>>>>>>> 893dabdcfa (feat(orcamento): telas e funcoes que usam o banco novo do orcamento)
        </Alert>
      )}

      {!isLoading && !error && (data ?? []).length === 0 && semExcecao === 0 && (
        <Alert>
          <ShieldCheck className="h-4 w-4" />
          <AlertTitle>Ninguém pendente</AlertTitle>
          <AlertDescription>
            Todos os usuários supervisor+ já têm MFA verificado. A trava de AAL2 vale para todos.
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && (semExcecao > 0 || comExcecao > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Bloqueados (sem MFA e sem exceção)</CardDescription>
              <CardTitle className="text-3xl">{semExcecao}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Operando por exceção</CardDescription>
              <CardTitle className="text-3xl">{comExcecao}</CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Lista</CardTitle>
          <CardDescription>
            Para zerar esta lista, cada pessoa precisa cadastrar o fator na tela de segurança da
            conta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (data ?? []).length === 0 ? (
            <EmptyState
              variant="search"
              title="Nenhuma pendência"
              description="Todos os usuários supervisor+ já têm MFA verificado."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Usuário</th>
                    <th className="py-2 pr-4 font-medium">Papéis</th>
                    <th className="py-2 pr-4 font-medium">Situação</th>
                    <th className="py-2 pr-4 font-medium">Exceção desde</th>
                    <th className="py-2 font-medium">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {(data ?? []).map((row) => (
                    <tr key={row.user_id} className="border-b last:border-0">
                      <td className="py-2 pr-4 font-mono text-xs">{row.user_id}</td>
                      <td className="py-2 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {(row.roles ?? []).map((r) => (
                            <Badge key={r} variant="secondary">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 pr-4">
                        {row.tem_excecao ? (
                          <Badge variant="outline">Isento por exceção</Badge>
                        ) : (
                          <Badge variant="destructive">Bloqueado</Badge>
                        )}
                      </td>
                      <td className="py-2 pr-4">{fmt(row.granted_at)}</td>
                      <td className="py-2 text-muted-foreground">{row.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
