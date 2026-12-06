import { ImagePlus } from 'lucide-react';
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
import {
  useAsiaImageQueue,
  useAsiaImageQueueRequeue,
} from '@/hooks/admin/useAsiaImageQueue';

const STATUS_LABELS: Record<string, string> = {
  error: 'Com erro',
  pending: 'Na fila',
  uploading: 'Enviando',
};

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

function quando(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export default function AdminFilaImagensAsiaPage() {
  const query = useAsiaImageQueue();
  const requeue = useAsiaImageQueueRequeue();
  const dados = query.data;

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Fila de imagens Asia" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-fila-asia"
        >
          <ImagePlus className="h-6 w-6" aria-hidden />
          Fila de imagens Asia
        </h1>
        <p className="text-sm text-muted-foreground">
          Fotos do fornecedor Asia que ainda não foram copiadas para o nosso servidor de imagens.
          Enquanto um item está preso aqui, o produto aparece no site com a foto hospedada no
          fornecedor — se ele apagar a imagem, o produto fica sem foto.
        </p>
      </header>

      {query.isLoading && (
        <div className="space-y-3" data-testid="fila-asia-loading">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {query.isError && (
        <Card data-testid="fila-asia-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a fila de imagens.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query.error instanceof Error ? query.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-4" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {dados && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="fila-asia-kpis">
            <Kpi
              label="Presos na fila"
              value={String(dados.travados.length)}
              hint="produtos sem foto própria"
            />
            <Kpi
              label="Já copiadas"
              value={dados.totais.concluidos.toLocaleString('pt-BR')}
              hint={`última em ${quando(dados.totais.ultimo_concluido)}`}
            />
            <Kpi
              label="Tentativas de envio"
              value={dados.totais.tentativas_total.toLocaleString('pt-BR')}
              hint="somadas em toda a fila"
            />
            <Kpi
              label="Envios registrados"
              value={dados.envios_registrados.toLocaleString('pt-BR')}
              hint="um por tentativa"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Itens que não concluíram</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-fila-asia">
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Tentativas</TableHead>
                    <TableHead className="text-right">Dias na fila</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.travados.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-sm text-muted-foreground">
                        Nenhum item preso: toda foto do fornecedor já foi copiada para o nosso servidor.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.travados.map((item) => (
                      <TableRow key={item.queue_id} data-testid="linha-fila-asia">
                        <TableCell>
                          <span className="font-medium">{item.sku ?? '—'}</span>
                          <span className="block text-xs text-muted-foreground">
                            {item.produto ?? 'produto removido'}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.status === 'error' ? 'destructive' : 'secondary'}>
                            {STATUS_LABELS[item.status] ?? item.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {item.tentativas > 100 ? (
                            <Badge variant="destructive">
                              {item.tentativas.toLocaleString('pt-BR')}
                            </Badge>
                          ) : (
                            item.tentativas.toLocaleString('pt-BR')
                          )}
                        </TableCell>
                        <TableCell className="text-right">{item.dias_na_fila}</TableCell>
                        <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                          {item.erro ?? 'nenhum erro registrado'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={requeue.isPending}
                            onClick={() => requeue.mutate(item.queue_id)}
                          >
                            Reprocessar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {requeue.isError && (
            <p className="text-sm text-destructive" data-testid="fila-asia-requeue-error">
              {requeue.error instanceof Error
                ? requeue.error.message
                : 'Não foi possível reprocessar o item.'}
            </p>
          )}

          {requeue.isSuccess && !requeue.isPending && (
            <p className="text-sm text-muted-foreground" data-testid="fila-asia-requeue-ok">
              Item devolvido para a fila. A cópia roda no próximo ciclo automático.
            </p>
          )}

          <p className="text-xs text-muted-foreground">
            Apurado em {quando(dados.generated_at)}.
          </p>
        </>
      )}
    </div>
  );
}
