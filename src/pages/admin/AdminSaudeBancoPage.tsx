/**
 * AdminSaudeBancoPage — /admin/saude-banco
 *
 * Painel de saude do banco. Le `fn_system_health_overview()`, que roda os
 * checks dentro do proprio Postgres. Quando o resumo falha, a tela mostra o
 * erro do banco em vez de pintar tudo de verde.
 */
import { AlertTriangle, Database, HeartPulse, RefreshCw, ShieldCheck } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useSystemHealth } from '@/hooks/admin/useSystemHealth';

function inteiro(valor: number): string {
  return valor.toLocaleString('pt-BR');
}

function reais(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function pct(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

function dataHora(iso: string): string {
  if (iso.length === 0) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

export default function AdminSaudeBancoPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useSystemHealth();
  const resumo = data?.summary ?? null;
  const checks = data?.checks ?? [];
  const falhas = checks.filter((c) => !c.ok);
  const erroResumo = data?.summary_error ?? null;

  return (
    <>
      <PageSEO
        title="Saúde do banco"
        description="Checagens estruturais do banco de dados"
        path="/admin/saude-banco"
      />
      <div className="mx-auto w-full max-w-[1600px] animate-fade-in space-y-4 px-3 py-4 pb-24 md:pb-6 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2">
              <HeartPulse className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1
                data-testid="page-title-saude-banco"
                className="font-display text-2xl font-bold text-foreground"
              >
                Saúde do banco
              </h1>
              <p className="text-sm text-muted-foreground">
                Checagens rodadas no banco · apuração de {dataHora(data?.generated_at ?? '')}
              </p>
            </div>
          </div>
          <Button
            data-testid="saude-banco-refresh"
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => {
              void refetch();
            }}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>

        {isLoading ? (
          <div data-testid="saude-banco-loading" className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : null}

        {isError ? (
          <Card data-testid="saude-banco-error" className="border-destructive/40">
            <CardContent className="flex items-start gap-3 py-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium text-foreground">Não foi possível ler a saúde do banco</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error ? error.message : 'Erro desconhecido'}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {erroResumo !== null ? (
          <Card data-testid="saude-banco-summary-error" className="border-destructive/40">
            <CardContent className="flex items-start gap-3 py-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium text-foreground">
                  O resumo de saúde falhou dentro do banco
                </p>
                <p className="font-mono text-sm text-muted-foreground">{erroResumo}</p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {data !== null && !isLoading ? (
          <div
            data-testid="saude-banco-kpis"
            className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <ShieldCheck className="h-4 w-4" /> Checagens aprovadas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-foreground">
                  {checks.length - falhas.length} / {checks.length}
                </p>
                <p className="text-xs text-muted-foreground">
                  {falhas.length === 0 ? 'Nenhuma falha estrutural' : `${falhas.length} com falha`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Database className="h-4 w-4" /> Tabelas sem proteção
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-foreground">
                  {resumo === null ? '—' : inteiro(resumo.tabelas_sem_rls)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {resumo === null
                    ? 'resumo indisponível'
                    : `${inteiro(resumo.backups_expostos)} de ${inteiro(resumo.backups_total)} backups expostos`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Produtos enriquecidos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-foreground">
                  {resumo === null ? '—' : pct(resumo.enriquecimento_pct)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {resumo === null
                    ? 'resumo indisponível'
                    : `${inteiro(resumo.produtos_com_ia)} de ${inteiro(resumo.produtos_ativos)} ativos`}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Faturamento 90 dias
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-foreground">
                  {resumo === null ? '—' : reais(resumo.faturamento_90d)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {resumo === null
                    ? 'resumo indisponível'
                    : `${inteiro(resumo.produtos_vendidos_90d)} produtos vendidos`}
                </p>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {data !== null && !isLoading ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Checagens estruturais</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {checks.length === 0 ? (
                <p data-testid="saude-banco-vazio" className="px-6 py-8 text-muted-foreground">
                  Nenhuma checagem retornada pelo banco.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table data-testid="tabela-saude-banco">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Checagem</TableHead>
                        <TableHead>Resultado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {checks.map((check) => (
                        <TableRow key={check.nome} data-testid="linha-saude-banco">
                          <TableCell className="font-mono text-xs">{check.nome}</TableCell>
                          <TableCell>
                            <Badge variant={check.ok ? 'secondary' : 'destructive'}>
                              {check.resultado}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        {resumo !== null ? (
          <Card data-testid="saude-banco-estoque">
            <CardHeader>
              <CardTitle className="text-base">Catálogo e reposição</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Variantes ativas</p>
                <p className="text-lg font-semibold">{inteiro(resumo.variantes_ativas)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Com data de reposição</p>
                <p className="text-lg font-semibold">{inteiro(resumo.variantes_com_reposicao)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Pendentes de IA</p>
                <p className="text-lg font-semibold">{inteiro(resumo.produtos_pendentes_ia)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Listas de favoritos</p>
                <p className="text-lg font-semibold">{inteiro(resumo.listas_favoritos)}</p>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
