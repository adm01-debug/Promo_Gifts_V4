/**
 * B2bCollectionDetailPage — /colecoes/promo/:slug
 * Produtos de uma coleção Promo (b2b_collection_products). Owner/admin adicionam e removem produtos
 * das coleções curadas; as 3 dinâmicas (Novidades, Liquidação, Linha Têxtil) são só leitura.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Package, RefreshCw, Trash2 } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { EmptyState } from '@/components/common/EmptyState';
import { ProductSearchPicker } from '@/components/admin/products/ProductSearchPicker';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import {
  B2B_COLLECTION_PRODUCTS_PAGE_SIZE,
  isDynamicB2bCollection,
  useB2bCollectionBySlug,
  useB2bCollectionMutations,
  useB2bCollectionProducts,
} from '@/hooks/collections/useB2bCollections';

export default function B2bCollectionDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [page, setPage] = useState(0);

  const collectionQuery = useB2bCollectionBySlug(slug);
  const collection = collectionQuery.data ?? null;
  const productsQuery = useB2bCollectionProducts(collection?.id, page);
  const { addProduct, removeProduct } = useB2bCollectionMutations(null);

  const isDynamic = collection ? isDynamicB2bCollection(collection.id) : false;
  const canEditProducts = Boolean(isAdmin) && !isDynamic;
  const items = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data]);
  const total = productsQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / B2B_COLLECTION_PRODUCTS_PAGE_SIZE));
  // Removeu o último item da última página: volta para a primeira.
  useEffect(() => {
    if (page > 0 && productsQuery.isSuccess && items.length === 0) setPage(0);
  }, [page, productsQuery.isSuccess, items.length]);
  const shownIds = useMemo(() => new Set(items.map((i) => i.productId)), [items]);

  const back = (
    <Button
      variant="ghost"
      size="sm"
      className="gap-1.5 px-2 text-xs"
      onClick={() => navigate('/colecoes?aba=promo')}
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      Coleções Promo
    </Button>
  );

  if (collectionQuery.isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1920px] space-y-4 px-3 py-4 lg:px-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (collectionQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-[1920px] space-y-4 px-3 py-4 lg:px-6">
        {back}
        <EmptyState
          variant="error"
          title="Não foi possível carregar a coleção"
          action={{ label: 'Tentar novamente', onClick: () => collectionQuery.refetch() }}
        />
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="mx-auto w-full max-w-[1920px] space-y-4 px-3 py-4 lg:px-6">
        {back}
        <EmptyState
          variant="collections"
          title="Coleção não encontrada"
          description="Ela pode ter sido removida ou estar oculta para o seu perfil."
        />
      </div>
    );
  }

  return (
    <>
      <PageSEO
        title={collection.name}
        description={collection.description ?? 'Coleção comercial Promo.'}
        path={`/colecoes/promo/${collection.slug}`}
      />
      <div className="mx-auto w-full max-w-[1920px] space-y-4 px-3 py-4 pb-24 lg:px-6 xl:px-8">
        {back}
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">{collection.name}</h1>
          {collection.description && (
            <p className="mt-1 text-sm text-muted-foreground">{collection.description}</p>
          )}
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Package className="h-3 w-3" />
            {total} produto{total === 1 ? '' : 's'} ativo{total === 1 ? '' : 's'}
          </p>
        </div>

        {isDynamic && (
          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            Coleção sincronizada diariamente: os produtos entram e saem automaticamente e não podem
            ser editados aqui.
          </div>
        )}

        {canEditProducts && (
          <div className="max-w-xl space-y-1 rounded-lg border p-3">
            <p className="text-xs font-semibold">Adicionar produto à coleção</p>
            <ProductSearchPicker
              disabled={addProduct.isPending}
              excludeIds={shownIds}
              onSelect={(p) => addProduct.mutate({ collectionId: collection.id, productId: p.id })}
            />
          </div>
        )}

        {productsQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-lg" />
            ))}
          </div>
        ) : productsQuery.isError ? (
          <EmptyState
            variant="error"
            title="Não foi possível carregar os produtos"
            action={{ label: 'Tentar novamente', onClick: () => productsQuery.refetch() }}
          />
        ) : items.length === 0 ? (
          <EmptyState variant="products" title="Nenhum produto nesta coleção" />
        ) : (
          <>
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6"
              data-testid="b2b-collection-products"
            >
              {items.map((item) => (
                <div
                  key={item.linkId}
                  className="group relative overflow-hidden rounded-lg border bg-card"
                >
                  <Link to={`/produto/${item.productId}`} className="block">
                    <div className="aspect-square bg-muted">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Package className="h-8 w-8 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-0.5 p-2">
                      <p className="line-clamp-2 text-xs font-medium">{item.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{item.sku}</p>
                    </div>
                  </Link>
                  {canEditProducts && (
                    <Button
                      size="icon"
                      variant="secondary"
                      className="absolute right-1 top-1 h-7 w-7 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`Remover ${item.name} da coleção`}
                      disabled={removeProduct.isPending}
                      onClick={() =>
                        removeProduct.mutate({ collectionId: collection.id, linkId: item.linkId })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {pageCount > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </Button>
                <span className="text-xs text-muted-foreground">
                  Página {page + 1} de {pageCount}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= pageCount}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
