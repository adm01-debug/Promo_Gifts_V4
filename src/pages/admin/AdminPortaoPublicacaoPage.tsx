import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff, ShieldCheck, Tag } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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
import {
  PUBLICATION_HOLD_LIMIT,
  publicationHoldReasonLabel,
  usePublicationHolds,
  type PublicationHold,
} from '@/hooks/products/usePublicationHolds';

const ONLY_OPEN = 'abertas';
const ALL_HOLDS = 'todas';

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function ReasonBadges({ hold }: { hold: PublicationHold }) {
  if (hold.releasedAt) {
    return (
      <Badge variant="outline" className="gap-1">
        <ShieldCheck className="h-3 w-3" aria-hidden />
        Publicado
      </Badge>
    );
  }
  if (hold.reasons.length === 0) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {hold.reasons.map((reason) => (
        <Badge key={reason} variant="secondary" className="gap-1">
          {reason === 'sem_imagem' ? (
            <ImageOff className="h-3 w-3" aria-hidden />
          ) : (
            <Tag className="h-3 w-3" aria-hidden />
          )}
          {publicationHoldReasonLabel(reason)}
        </Badge>
      ))}
    </div>
  );
}

export default function AdminPortaoPublicacaoPage() {
  const [filter, setFilter] = useState<string>(ONLY_OPEN);
  const onlyOpen = filter === ONLY_OPEN;
  const holds = usePublicationHolds(onlyOpen);

  const items = useMemo(() => holds.data ?? [], [holds.data]);
  const abertas = useMemo(() => items.filter((h) => !h.releasedAt).length, [items]);

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Portão de publicação" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-portao-publicacao"
        >
          <ShieldCheck className="h-6 w-6" aria-hidden />
          Portão de publicação
        </h1>
        <p className="text-sm text-muted-foreground">
          Produto novo trazido pela esteira do fornecedor só entra no site com foto e preço. Esta
          lista mostra quem está esperando e o que falta. Assim que o dado chega, o produto é
          publicado sozinho — não há nada para clicar aqui.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-64" data-testid="filter-holds">
            <SelectValue placeholder="Situação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ONLY_OPEN}>Só os que estão esperando</SelectItem>
            <SelectItem value={ALL_HOLDS}>Esperando e já publicados</SelectItem>
          </SelectContent>
        </Select>

        {holds.data && (
          <span className="text-sm text-muted-foreground" data-testid="portao-total">
            {abertas} {abertas === 1 ? 'produto esperando' : 'produtos esperando'}
            {!onlyOpen && items.length !== abertas ? ` · ${items.length} no histórico` : ''}
          </span>
        )}
      </div>

      {holds.isLoading && (
        <div className="space-y-3" data-testid="portao-loading">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}

      {!holds.isLoading && holds.error && (
        <Card data-testid="portao-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a lista.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {holds.error instanceof Error ? holds.error.message : 'Erro desconhecido.'}
            </p>
            <Button
              className="mt-4"
              onClick={() => {
                void holds.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {!holds.isLoading && !holds.error && holds.data && (
        <>
          {items.length === 0 ? (
            <Card data-testid="portao-empty">
              <CardContent className="p-6 text-sm text-muted-foreground">
                {onlyOpen
                  ? 'Nenhum produto esperando foto ou preço para ser publicado.'
                  : 'Nenhum produto passou pelo portão de publicação até agora.'}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table data-testid="portao-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Fornecedor</TableHead>
                      <TableHead>O que falta</TableHead>
                      <TableHead>Esperando desde</TableHead>
                      <TableHead>Publicado em</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((hold) => (
                      <TableRow key={hold.productId} data-testid="portao-row">
                        <TableCell>
                          <Link
                            to={`/admin/cadastros/produto/${hold.productId}`}
                            className="font-medium underline-offset-4 hover:underline"
                            data-testid="portao-product-link"
                          >
                            {hold.productName ?? 'Produto sem nome'}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {hold.sku ?? hold.supplierReference ?? '—'}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">{hold.supplierName ?? '—'}</TableCell>
                        <TableCell>
                          <ReasonBadges hold={hold} />
                        </TableCell>
                        <TableCell className="text-sm">{formatDate(hold.createdAt)}</TableCell>
                        <TableCell className="text-sm">{formatDate(hold.releasedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {items.length >= PUBLICATION_HOLD_LIMIT && (
            <p className="text-sm text-muted-foreground" data-testid="portao-limite">
              Mostrando os {PUBLICATION_HOLD_LIMIT} mais recentes.
            </p>
          )}
        </>
      )}
    </div>
  );
}
