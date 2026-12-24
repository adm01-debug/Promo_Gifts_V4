import { useState } from 'react';
import { AlertCircle, CheckCircle2, Play, RefreshCw, TriangleAlert } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useBackendDiagnostic } from '@/hooks/admin/useBackendDiagnostic';
import type { BackendDiagnostico } from '@/lib/diagnostics/registry';
import {
  colunasDe,
  paraLinhas,
  paraMetricas,
  textoDaCelula,
  tomDoStatus,
} from '@/lib/diagnostics/shape';

const LIMITE_LINHAS = 50;

function SeloStatus({ valor }: { valor: unknown }) {
  const tom = tomDoStatus(valor);
  if (tom === 'neutro') return <>{textoDaCelula(valor)}</>;
  const Icone = tom === 'ok' ? CheckCircle2 : tom === 'erro' ? AlertCircle : TriangleAlert;
  const variante = tom === 'ok' ? 'secondary' : tom === 'erro' ? 'destructive' : 'outline';
  return (
    <Badge variant={variante} className="gap-1">
      <Icone className="h-3 w-3" />
      {textoDaCelula(valor)}
    </Badge>
  );
}

function ehColunaStatus(nome: string): boolean {
  return /status|result|problem|severity|situacao|situação/i.test(nome);
}

export function BackendDiagnosticCard({ diagnostico }: { diagnostico: BackendDiagnostico }) {
  const [rodar, setRodar] = useState(false);
  const query = useBackendDiagnostic(diagnostico, rodar);

  const linhas = paraLinhas(query.data?.bruto);
  const colunas = colunasDe(linhas);
  const metricas = paraMetricas(query.data?.bruto);
  const jaRodou = !!query.data || query.isError;

  return (
    <Card data-testid={`diagnostico-${diagnostico.rpc}`}>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{diagnostico.titulo}</CardTitle>
            <CardDescription>{diagnostico.descricao}</CardDescription>
          </div>
          <Button
            variant={jaRodou ? 'outline' : 'default'}
            size="sm"
            onClick={() => {
              if (rodar) {
                query.refetch().catch(() => undefined);
              } else {
                setRodar(true);
              }
            }}
            disabled={query.isFetching}
            data-testid={`rodar-${diagnostico.rpc}`}
          >
            {jaRodou ? <RefreshCw className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}
            {query.isFetching ? 'Consultando…' : jaRodou ? 'Atualizar' : 'Consultar'}
          </Button>
        </div>
        <code className="w-fit rounded bg-muted px-1.5 py-0.5 text-xs">{diagnostico.rpc}</code>
      </CardHeader>

      {rodar && (
        <CardContent>
          {query.isFetching && !query.data ? (
            <div className="space-y-2" data-testid={`carregando-${diagnostico.rpc}`}>
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-5/6" />
            </div>
          ) : query.isError ? (
            <p className="text-sm text-destructive" data-testid={`erro-${diagnostico.rpc}`}>
              {query.error instanceof Error
                ? query.error.message
                : 'O banco recusou esta consulta.'}
            </p>
          ) : diagnostico.formato === 'json' ? (
            metricas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem dados no período.</p>
            ) : (
              <dl className="grid gap-2 sm:grid-cols-2" data-testid={`metricas-${diagnostico.rpc}`}>
                {metricas.map((m) => (
                  <div key={m.chave} className="rounded-md border px-2 py-1.5">
                    <dt className="truncate text-xs text-muted-foreground">{m.chave}</dt>
                    <dd className="text-sm font-medium">
                      {ehColunaStatus(m.chave) ? <SeloStatus valor={m.valor} /> : m.valor}
                    </dd>
                  </div>
                ))}
              </dl>
            )
          ) : linhas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nada apontado — tudo em ordem aqui.</p>
          ) : (
            <>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {colunas.map((c) => (
                        <TableHead key={c}>{c}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhas.slice(0, LIMITE_LINHAS).map((linha, i) => (
                      <TableRow key={i} data-testid={`linha-${diagnostico.rpc}`}>
                        {colunas.map((c) => (
                          <TableCell key={c} className="max-w-[320px] truncate">
                            {ehColunaStatus(c) ? (
                              <SeloStatus valor={linha[c]} />
                            ) : (
                              textoDaCelula(linha[c])
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {linhas.length > LIMITE_LINHAS
                  ? `Mostrando ${LIMITE_LINHAS} de ${linhas.length} linhas.`
                  : `${linhas.length} linha(s).`}
              </p>
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}
