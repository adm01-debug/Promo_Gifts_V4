/**
 * /admin/uso-do-catalogo — como o catálogo é realmente usado.
 *
 * Mostra o que já era gravado em `public.catalog_analytics` (reordenações da
 * vitrine) e em `public.voice_command_logs` (comandos de voz) e que nenhuma
 * tela lia. Leitura direta das tabelas, sem nada novo no banco.
 */
import { useState } from 'react';
import { BarChart3 } from 'lucide-react';

import { PageSEO } from '@/components/seo/PageSEO';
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
import { SORT_OPTIONS } from '@/constants/filters';
import { useCatalogUsageAnalytics } from '@/hooks/admin/useCatalogUsageAnalytics';

const PERIODOS: Array<{ label: string; dias: number | null }> = [
  { label: '30 dias', dias: 30 },
  { label: '90 dias', dias: 90 },
  { label: '12 meses', dias: 365 },
  { label: 'Tudo', dias: null },
];

const ROTULOS = new Map(SORT_OPTIONS.map((o) => [o.value, o.label]));

function rotuloOrdenacao(valor: string): string {
  return ROTULOS.get(valor) ?? valor;
}

function inteiro(n: number): string {
  return n.toLocaleString('pt-BR');
}

function pct(n: number): string {
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`;
}

function dia(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR');
}

function dataHora(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR');
}

function segundos(ms: number | null): string {
  if (ms === null) return '—';
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`;
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminUsoCatalogoPage() {
  const [dias, setDias] = useState<number | null>(null);
  const { data, isLoading, isError, error } = useCatalogUsageAnalytics(dias);

  const ordenacao = data?.ordenacao;
  const voz = data?.voz;
  const preferida = ordenacao?.porOrdenacao[0];

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Uso do catálogo" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-uso-catalogo"
        >
          <BarChart3 className="h-6 w-6" aria-hidden />
          Uso do catálogo
        </h1>
        <p className="text-sm text-muted-foreground">
          Por qual critério a vitrine é reordenada, quantas vezes isso acontece com a tela vazia e
          quanto o comando de voz é usado. Serve para decidir como o catálogo abre e onde está se
          perdendo tempo de atendimento.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <Button
            key={p.label}
            type="button"
            size="sm"
            variant={p.dias === dias ? 'default' : 'outline'}
            onClick={() => setDias(p.dias)}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {isLoading && (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          data-testid="uso-catalogo-loading"
        >
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <Card>
          <CardContent className="p-4 text-sm text-destructive" data-testid="uso-catalogo-erro">
            Não foi possível carregar o uso do catálogo:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </CardContent>
        </Card>
      )}

      {ordenacao && voz && (
        <>
          <Card>
            <CardContent
              className="p-4 text-sm text-muted-foreground"
              data-testid="uso-catalogo-representatividade"
            >
              Base: {inteiro(ordenacao.usuarios)} {ordenacao.usuarios === 1 ? 'pessoa' : 'pessoas'}{' '}
              em {inteiro(ordenacao.total)} reordenações, de {dia(ordenacao.primeiro)} a{' '}
              {dia(ordenacao.ultimo)}. Mostra como o catálogo é usado, não quem na equipe usa — com
              poucas pessoas na base, não serve para comparar vendedores.
              {ordenacao.truncado && ' Volume acima do teto de leitura: os números estão parciais.'}
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi
              label="Reordenações"
              value={inteiro(ordenacao.total)}
              hint={`${inteiro(ordenacao.comBusca)} com busca ativa`}
            />
            <Kpi
              label="Critério preferido"
              value={preferida ? rotuloOrdenacao(preferida.sortBy) : '—'}
              hint={preferida ? `${pct(preferida.pct)} das reordenações` : undefined}
            />
            <Kpi
              label="Reordenou tela vazia"
              value={pct(ordenacao.semResultadoPct)}
              hint={`${inteiro(ordenacao.semResultado)} vezes sem nenhum produto na tela`}
            />
            <Kpi
              label="Comandos de voz"
              value={inteiro(voz.total)}
              hint={`${inteiro(voz.sucesso)} concluídos · ${inteiro(voz.falha)} com falha`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Critério de ordenação escolhido</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {ordenacao.porOrdenacao.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">
                    Nenhuma reordenação registrada no período.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Critério</TableHead>
                        <TableHead className="text-right">Vezes</TableHead>
                        <TableHead className="text-right">Share</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ordenacao.porOrdenacao.map((o) => (
                        <TableRow key={o.sortBy}>
                          <TableCell>{rotuloOrdenacao(o.sortBy)}</TableCell>
                          <TableCell className="text-right">{inteiro(o.n)}</TableCell>
                          <TableCell className="text-right">{pct(o.pct)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Trocas mais frequentes</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {ordenacao.transicoes.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">
                    Nenhuma troca de critério registrada no período.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Saiu de</TableHead>
                        <TableHead>Foi para</TableHead>
                        <TableHead className="text-right">Vezes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ordenacao.transicoes.map((t) => (
                        <TableRow key={`${t.de}-${t.para}`}>
                          <TableCell>{rotuloOrdenacao(t.de)}</TableCell>
                          <TableCell>{rotuloOrdenacao(t.para)}</TableCell>
                          <TableCell className="text-right">{inteiro(t.n)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tamanho da lista reordenada</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Navegando sem busca
                </p>
                <p className="mt-1 font-display text-xl font-bold">
                  {ordenacao.mediaResultadosSemBusca === null
                    ? '—'
                    : inteiro(Math.round(ordenacao.mediaResultadosSemBusca))}
                </p>
                <p className="text-xs text-muted-foreground">produtos na tela, em média</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Depois de buscar
                </p>
                <p className="mt-1 font-display text-xl font-bold">
                  {ordenacao.mediaResultadosComBusca === null
                    ? '—'
                    : inteiro(Math.round(ordenacao.mediaResultadosComBusca))}
                </p>
                <p className="text-xs text-muted-foreground">produtos na tela, em média</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Comando de voz — {inteiro(voz.total)} usos, {inteiro(voz.usuarios)}{' '}
                {voz.usuarios === 1 ? 'pessoa' : 'pessoas'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Kpi label="Concluídos" value={inteiro(voz.sucesso)} />
                <Kpi label="Com falha" value={inteiro(voz.falha)} />
                <Kpi label="Tempo médio" value={segundos(voz.duracaoMediaMs)} />
              </div>
              {voz.total === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum comando de voz registrado no período.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Quando</TableHead>
                      <TableHead>O que foi pedido</TableHead>
                      <TableHead>Resultado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {voz.ultimos.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="whitespace-nowrap">
                          {dataHora(v.created_at)}
                        </TableCell>
                        <TableCell className="max-w-[28rem] truncate">{v.transcript}</TableCell>
                        <TableCell>{v.success ? 'Concluído' : 'Falhou'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <p className="text-xs text-muted-foreground">
                Período dos registros: {dia(voz.primeiro)} a {dia(voz.ultimo)}.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
