import { useParams } from 'react-router-dom';
import { CalendarClock, Link2Off, Package } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { PageSEO } from '@/components/seo/PageSEO';
import { formatCurrency } from '@/lib/format';
import { usePublicCollection } from '@/hooks/collections/usePublicCollection';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * Colecao compartilhada — `/colecao-publica/:token`.
 *
 * Acessivel sem login (rota em `public-routes`). Todo o estado vem do banco e
 * a autorizacao e a RPC `get_colecao_publica`; a pagina nao confia em nada que
 * venha da URL alem do proprio token.
 */
export default function PublicCollectionPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, isError, refetch } = usePublicCollection(token);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-56 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
        <h1 className="text-xl font-semibold">Não foi possível abrir a coleção</h1>
        <p className="text-sm text-muted-foreground">
          Verifique a sua conexão com a internet e tente novamente.
        </p>
        <Button onClick={() => refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
        <div className="rounded-full bg-muted p-4">
          <Link2Off className="h-8 w-8 text-muted-foreground" />
        </div>
        <h1 className="text-xl font-semibold">Link inválido ou expirado</h1>
        <p className="text-sm text-muted-foreground">
          Esta coleção não está mais compartilhada ou passou do prazo de validade. Peça um novo link
          ao seu vendedor.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageSEO
        title={data.name}
        description={data.description ?? `Coleção ${data.name} compartilhada pela Promo Brindes.`}
        noIndex
      />

      <header className="flex flex-col gap-2 border-b pb-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-primary/20 text-xl"
            style={{ backgroundColor: `${data.color ?? '#6366f1'}20` }}
          >
            {data.icon ?? '📦'}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{data.name}</h1>
            <p className="text-sm text-muted-foreground">
              {data.items.length} {data.items.length === 1 ? 'produto' : 'produtos'}
            </p>
          </div>
        </div>
        {data.description && <p className="text-sm text-muted-foreground">{data.description}</p>}
        {data.shareExpiresAt && (
          <Badge variant="secondary" className="w-fit gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" />
            Disponível até{' '}
            {format(new Date(data.shareExpiresAt), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </Badge>
        )}
      </header>

      {data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Package className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Esta coleção ainda não tem produtos.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              {item.thumbnailUrl ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.productName ?? 'Produto da coleção'}
                  loading="lazy"
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center bg-muted">
                  <Package className="h-10 w-10 text-muted-foreground" />
                </div>
              )}
              <CardContent className="space-y-1.5 p-3">
                <p className="line-clamp-2 text-sm font-medium">
                  {item.productName ?? 'Produto indisponível'}
                </p>
                {item.colorName && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border"
                      style={{ backgroundColor: item.colorHex ?? 'transparent' }}
                    />
                    <span className="truncate">{item.colorName}</span>
                  </div>
                )}
                {item.priceAtSave !== null && (
                  <p className="text-sm font-semibold">{formatCurrency(item.priceAtSave)}</p>
                )}
                {item.notes && (
                  <p className="line-clamp-2 text-xs text-muted-foreground">{item.notes}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
