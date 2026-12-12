/**
 * B2bCollectionsTab — aba "Coleções Promo" em /colecoes.
 * Lista as coleções comerciais curadas (tabela `b2b_collections`) com selo de destaque e contagem de
 * produtos. Owner/admin também criam, editam, destacam, ocultam e excluem coleções.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Package, Plus, RefreshCw, Star, Pencil, Trash2, EyeOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import {
  isDynamicB2bCollection,
  useB2bCollectionMutations,
  useB2bCollections,
  type B2bCollection,
} from '@/hooks/collections/useB2bCollections';
import { B2bCollectionFormDialog } from './B2bCollectionFormDialog';

export function B2bCollectionsTab() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { currentOrg } = useOrganization();
  const canManage = Boolean(isAdmin);
  const { data: collections = [], isLoading, isError, refetch } = useB2bCollections(canManage);
  const { createCollection, updateCollection, deleteCollection } = useB2bCollectionMutations(
    currentOrg?.id,
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<B2bCollection | null>(null);
  const [deleting, setDeleting] = useState<B2bCollection | null>(null);

  if (isLoading) {
    return (
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        data-testid="b2b-collections-loading"
      >
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <EmptyState
        variant="error"
        title="Não foi possível carregar as coleções Promo"
        description="Ocorreu um erro ao buscar as coleções comerciais. Tente novamente."
        action={{ label: 'Tentar novamente', onClick: () => refetch() }}
      />
    );
  }

  return (
    <div className="space-y-4" data-testid="b2b-collections-tab">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Coleções comerciais curadas pela Promo. Novidades, Liquidação e Linha Têxtil são
          sincronizadas diariamente.
        </p>
        {canManage && (
          <Button
            size="sm"
            className="h-8 shrink-0 px-3 text-xs"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1 h-3 w-3" />
            Nova coleção Promo
          </Button>
        )}
      </div>

      {collections.length === 0 ? (
        <EmptyState
          variant="collections"
          title="Nenhuma coleção Promo disponível"
          description="Quando houver coleções comerciais publicadas, elas aparecem aqui."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {collections.map((c) => (
            <div
              key={c.id}
              className="group relative overflow-hidden rounded-xl border border-border/50 bg-card transition-all hover:border-primary/40 hover:shadow-md"
              data-testid={`b2b-collection-${c.slug}`}
            >
              <button
                type="button"
                className="block w-full text-left"
                onClick={() => navigate(`/colecoes/promo/${c.slug}`)}
                aria-label={`Abrir coleção ${c.name}`}
              >
                <div className="flex aspect-[16/9] items-center justify-center overflow-hidden bg-muted">
                  {c.image_url ? (
                    <img
                      src={c.image_url}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <FolderOpen className="h-12 w-12 text-primary/60" />
                  )}
                </div>
                <div className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-semibold text-foreground">{c.name}</h3>
                    {c.is_featured && (
                      <Badge variant="secondary" className="gap-1 text-[10px]">
                        <Star className="h-3 w-3" />
                        Destaque
                      </Badge>
                    )}
                    {!c.is_public && (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <EyeOff className="h-3 w-3" />
                        Oculta
                      </Badge>
                    )}
                    {isDynamicB2bCollection(c.id) && (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <RefreshCw className="h-3 w-3" />
                        Sincronizada
                      </Badge>
                    )}
                  </div>
                  {c.description && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">{c.description}</p>
                  )}
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Package className="h-3 w-3" />
                    {c.product_count} produto{c.product_count === 1 ? '' : 's'}
                  </p>
                </div>
              </button>
              {canManage && (
                <div className="flex justify-end gap-1 border-t px-2 py-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 px-2 text-xs"
                    aria-label={
                      c.is_featured ? `Remover destaque de ${c.name}` : `Destacar ${c.name}`
                    }
                    disabled={updateCollection.isPending}
                    onClick={() =>
                      updateCollection.mutate({ id: c.id, input: { is_featured: !c.is_featured } })
                    }
                  >
                    <Star className="h-3.5 w-3.5" />
                    {c.is_featured ? 'Tirar destaque' : 'Destacar'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2"
                    aria-label={`Editar ${c.name}`}
                    onClick={() => {
                      setEditing(c);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {!isDynamicB2bCollection(c.id) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      aria-label={`Excluir ${c.name}`}
                      onClick={() => setDeleting(c)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <B2bCollectionFormDialog
        open={formOpen}
        collection={editing}
        busy={createCollection.isPending || updateCollection.isPending}
        onClose={() => setFormOpen(false)}
        onSubmit={async (input) => {
          if (editing) await updateCollection.mutateAsync({ id: editing.id, input });
          else await createCollection.mutateAsync(input);
          setFormOpen(false);
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        variant="destructive"
        title="Excluir coleção Promo?"
        description={
          deleting
            ? `"${deleting.name}" e os ${deleting.product_count} vínculos de produto serão removidos. Os produtos não são excluídos.`
            : undefined
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        loading={deleteCollection.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteCollection.mutateAsync(deleting.id);
            setDeleting(null);
          } catch {
            // toast de erro já emitido pelo hook
          }
        }}
      />
    </div>
  );
}
