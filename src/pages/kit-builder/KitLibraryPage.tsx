/**
 * Kit Library — Biblioteca unificada de kits do vendedor + sugeridos pelo sistema.
 * 3 abas (Meus / Sugeridos / Favoritos) com busca, filtros visuais, categorias e ordenação.
 * Inclui pin/destaque, ordenação por uso recente e badge de adoção (admin-only).
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  LayoutGrid,
  Library,
  List,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import { PageSEO } from '@/components/seo/PageSEO';
import { KitCard, type KitCardData } from '@/components/kit-library/KitCard';
import { KitCardSkeletonGrid } from '@/components/kit-library/KitCardSkeleton';
import { KitLibraryFilters, type SortOption } from '@/components/kit-library/KitLibraryFilters';
import { KitTemplatePreviewDialog } from '@/components/kit-library/KitTemplatePreviewDialog';
import { KitCategoryChips } from '@/components/kit-library/KitCategoryChips';
import { KitLibraryStats } from '@/components/kit-library/KitLibraryStats';
import { KitComparisonDialog, toComparisonKit } from '@/components/kit-builder/KitComparisonDialog';
import { KitCompareBar, nextCompareSelection } from '@/components/kit-library/KitCompareBar';
import {
  useCustomKitPersistence,
  useKitTemplates,
  type CustomKitRow,
  type KitTemplateRow,
} from '@/hooks/kit-builder';
import { getKitStatusBadge } from '@/lib/kit-builder/persistence';
import { duplicateCustomKit } from '@/lib/kit-library/duplicateCustomKit';
import { sanitizeError } from '@/lib/security/sanitize-error';
import { newRequestId } from '@/lib/telemetry/requestId';
import { cn } from '@/lib/utils';

// 'ready' e não 'published'/'shared': getPersistedKitStatus
// (src/lib/kit-builder/persistence.ts:31) só grava 'draft' ou 'ready'. O filtro
// "Publicados" casava com status que nunca existem e vinha sempre vazio, enquanto
// um kit pronto não aparecia em filtro nenhum. 'archived' fica: persistence.ts:38
// ainda rotula esse estado e ele é alcançável fora do fluxo de salvar.
type KitStatusFilter = 'all' | 'archived' | 'draft' | 'ready';
type LibraryView = 'grid' | 'list';

function getItemsCount(items: unknown): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum: number, it: unknown) => {
    const obj = it as { quantity?: number };
    return sum + (obj?.quantity ?? 1);
  }, 0);
}

function snapshotImageUrl(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  for (const key of ['imageUrl', 'primary_image_url', 'image_url']) {
    const candidate = row[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  if (Array.isArray(row.images)) {
    const image = row.images.find(
      (candidate): candidate is string =>
        typeof candidate === 'string' && candidate.trim().length > 0,
    );
    if (image) return image;
  }
  return null;
}

function customKitCoverImage(kit: CustomKitRow): string | null {
  return (
    snapshotImageUrl(kit.box_data) || kit.items_data.map(snapshotImageUrl).find(Boolean) || null
  );
}

/** Reads the quote client saved with the draft, mirroring useKitBuilderPageState's reader. */
function extractDraftClientName(personalizationData: unknown): string | null {
  if (!personalizationData || typeof personalizationData !== 'object') return null;
  const draft = (personalizationData as Record<string, unknown>).__draft;
  if (!draft || typeof draft !== 'object') return null;
  const client = (draft as Record<string, unknown>).quoteClient;
  if (!client || typeof client !== 'object') return null;
  const name = (client as Record<string, unknown>).client_name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

function applySort<
  T extends {
    name: string;
    total_price: number;
    updated_at?: string;
    usage_count?: number;
    last_used_at?: string | null;
  },
>(list: T[], sort: SortOption): T[] {
  const arr = [...list];
  switch (sort) {
    case 'price-desc':
      arr.sort((a, b) => Number(b.total_price) - Number(a.total_price));
      break;
    case 'name-asc':
      arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      break;
    case 'usage-desc':
      arr.sort((a, b) => (b.usage_count ?? 0) - (a.usage_count ?? 0));
      break;
    case 'last-used':
      arr.sort((a, b) => (b.last_used_at || '').localeCompare(a.last_used_at || ''));
      break;
    case 'recent':
    default:
      arr.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  }
  return arr;
}

/** The library is "Meus kits", even for coordinators whose RLS can read more. */
export async function fetchOwnKits(userId: string): Promise<CustomKitRow[]> {
  if (!userId) throw new Error('Não autenticado');
  const { data, error } = await supabase
    .from('custom_kits')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as CustomKitRow[];
}

/**
 * Update/delete em `custom_kits` filtrado por `user_id` NÃO falha quando o kit
 * sumiu (outra aba excluiu) nem quando a RLS barra a linha: o PostgREST devolve
 * sucesso com 0 linhas e a tela anunciava uma ação que nunca gravou nada.
 * `.select('id')` devolve as linhas de fato afetadas para conferir.
 */
const KIT_NAO_ENCONTRADO = 'Este kit não existe mais ou você não tem acesso a ele';

export async function deleteOwnKit(userId: string, id: string): Promise<void> {
  if (!userId) throw new Error('Não autenticado');
  const { data, error } = await supabase
    .from('custom_kits')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(KIT_NAO_ENCONTRADO);
}

/**
 * L420: arquivar kit. O filtro "Arquivados" da biblioteca existia mas nada
 * gravava `status`, então ele vinha sempre vazio e a única saída era excluir.
 * Reativar volta como 'draft' — o status anterior ('ready') não é recuperável
 * e 'draft' nunca promete um kit válido que não é.
 */
export async function setOwnKitStatus(
  userId: string,
  id: string,
  status: 'archived' | 'draft',
): Promise<void> {
  if (!userId) throw new Error('Não autenticado');
  const { data, error } = await supabase
    .from('custom_kits')
    .update({ status })
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(KIT_NAO_ENCONTRADO);
}

export async function setOwnKitFavorite(userId: string, id: string, value: boolean): Promise<void> {
  if (!userId) throw new Error('Não autenticado');
  // RPC oficial (20261224100000_kit_collaborator_access): aceita o dono e o colaborador
  // com permissao de edicao, mas nunca grava em nome de outra conta. Nao incrementa revision.
  const { data, error } = await supabase.rpc('set_custom_kit_favorite', {
    _kit_id: id,
    _is_favorite: value,
  });
  if (error) {
    if ((error as { code?: string }).code === '42501') throw new Error(KIT_NAO_ENCONTRADO);
    throw error;
  }
  if (!data) throw new Error(KIT_NAO_ENCONTRADO);
}

export default function KitLibraryPage() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { togglePinned } = useCustomKitPersistence();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'favorites' | 'mine' | 'suggested'>('mine');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOption>('recent');
  const [statusFilter, setStatusFilter] = useState<KitStatusFilter>('all');
  const [view, setView] = useState<LibraryView>('grid');
  const [previewTemplate, setPreviewTemplate] = useState<KitTemplateRow | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Mine
  const {
    data: myKits = [],
    isLoading: loadingMine,
    error: mineQueryError,
    refetch: refetchMine,
  } = useQuery({
    queryKey: ['custom-kits', user?.id],
    queryFn: () => fetchOwnKits(user?.id ?? ''),
    enabled: !!user?.id,
  });

  // Suggested
  const {
    templates,
    isLoading: loadingTemplates,
    templatesError,
    refetchTemplates,
    cloneTemplate,
    isCloning,
  } = useKitTemplates();
  const mineError = mineQueryError ? sanitizeError(mineQueryError) : null;

  // Mutations
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await deleteOwnKit(user?.id ?? '', id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-kits', user?.id] });
      toast.success('Kit excluído');
      setDeleteId(null);
    },
    onError: () => toast.error('Erro ao excluir'),
  });

  const favoriteMutation = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: boolean }) => {
      await setOwnKitFavorite(user?.id ?? '', id, value);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['custom-kits', user?.id] }),
    onError: () => toast.error('Erro ao atualizar favorito'),
  });

  const archiveMutation = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      await setOwnKitStatus(user?.id ?? '', id, archived ? 'archived' : 'draft');
      return archived;
    },
    onSuccess: (archived) => {
      queryClient.invalidateQueries({ queryKey: ['custom-kits', user?.id] });
      toast.success(archived ? 'Kit arquivado' : 'Kit reativado');
    },
    onError: () => toast.error('Erro ao arquivar kit'),
  });

  const duplicateMutation = useMutation({
    // A cópia vai pelo caminho canônico `save_custom_kit_atomic`
    // (src/lib/kit-library/duplicateCustomKit.ts), que confere quantidade,
    // preços e o formato de items_data/personalization_data no servidor. O
    // insert direto que havia aqui copiava total_price/items_price/box_price
    // para a tabela sem nenhuma conferência.
    mutationFn: async (kit: CustomKitRow) => {
      if (!user?.id) throw new Error('Não autenticado');
      return duplicateCustomKit(kit, newRequestId());
    },
    onSuccess: (newId) => {
      queryClient.invalidateQueries({ queryKey: ['custom-kits', user?.id] });
      toast.success('Kit duplicado. Abrindo a cópia...');
      if (newId) navigate(`/montar-kit?kit=${newId}`);
    },
    onError: () => toast.error('Erro ao duplicar'),
  });

  // Duplicar não passava por guarda: cada clique criava uma cópia extra e nenhuma abria.
  const handleDuplicate = (kit: CustomKitRow) => {
    if (duplicateMutation.isPending) return;
    duplicateMutation.mutate(kit);
  };

  // Derived
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    myKits.forEach((k) => {
      if (k.tag) set.add(k.tag);
    });
    templates.forEach((t) => {
      if (t.tag) set.add(t.tag);
    });
    return Array.from(set).sort();
  }, [myKits, templates]);

  const availableColors = useMemo(() => {
    const set = new Set<string>();
    myKits.forEach((k) => {
      if (k.color) set.add(k.color);
    });
    return Array.from(set);
  }, [myKits]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    templates.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set).sort();
  }, [templates]);

  // Filters
  const q = search.trim().toLowerCase();
  const matchKit = (k: CustomKitRow) => {
    if (q && !(k.name.toLowerCase().includes(q) || (k.tag || '').toLowerCase().includes(q)))
      return false;
    if (selectedTag && k.tag !== selectedTag) return false;
    if (selectedColor && k.color !== selectedColor) return false;
    if (statusFilter === 'draft' && k.status !== 'draft') return false;
    if (statusFilter === 'ready' && k.status !== 'ready') return false;
    if (statusFilter === 'archived' && k.status !== 'archived') return false;
    return true;
  };
  const matchTpl = (t: KitTemplateRow) => {
    if (
      q &&
      !(
        t.name.toLowerCase().includes(q) ||
        (t.tag || '').toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      )
    )
      return false;
    if (selectedTag && t.tag !== selectedTag) return false;
    if (selectedCategory && t.category !== selectedCategory) return false;
    return true;
  };

  const pinnedKit = useMemo(
    () => myKits.find((k) => k.is_pinned && matchKit(k)) || null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myKits, q, selectedTag, selectedColor, statusFilter],
  );

  const filteredMine = useMemo(
    () =>
      applySort(
        myKits.filter((k) => !k.is_pinned && matchKit(k)),
        sort,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myKits, q, selectedTag, selectedColor, statusFilter, sort],
  );
  const filteredFavs = useMemo(
    () =>
      applySort(
        myKits.filter((k) => k.is_favorite && matchKit(k)),
        sort,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [myKits, q, selectedTag, selectedColor, statusFilter, sort],
  );
  const filteredTpls = useMemo(
    () => applySort(templates.filter(matchTpl), sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [templates, q, selectedTag, selectedCategory, sort],
  );

  const toCard = (k: CustomKitRow): KitCardData => {
    return {
      id: k.id,
      name: k.name,
      description: k.description,
      tag: k.tag,
      color: k.color || '#3B82F6',
      icon: k.icon || 'Package',
      totalPrice: Number(k.total_price),
      itemsCount: getItemsCount(k.items_data),
      isFavorite: k.is_favorite,
      isPinned: k.is_pinned,
      coverImageUrl: customKitCoverImage(k),
      clientName: extractDraftClientName(k.personalization_data),
      updatedAt: k.updated_at,
      isDraft: k.status === 'draft',
      badge: getKitStatusBadge(k.status),
    };
  };

  const toggleCompare = (id: string) => setCompareIds((prev) => nextCompareSelection(prev, id));

  const selectedKits = myKits.filter((k) => compareIds.includes(k.id)).map(toComparisonKit);
  const compareEnabled = tab !== 'suggested';

  const tplToCard = (t: KitTemplateRow): KitCardData => ({
    id: t.id,
    name: t.name,
    description: t.description,
    tag: t.tag,
    color: t.color,
    icon: t.icon,
    totalPrice: Number(t.total_price),
    itemsCount: getItemsCount(t.items_data),
    badge: t.usage_count >= 5 ? 'Popular' : t.category,
    usageBadge: isAdmin ? `${t.usage_count} uso${t.usage_count === 1 ? '' : 's'}` : undefined,
    coverImageUrl: t.cover_image_url,
  });

  const handleClone = async (template: KitTemplateRow) => {
    const created = await cloneTemplate(template);
    setPreviewTemplate(null);
    if (created && typeof created === 'object' && 'id' in created) {
      navigate(`/montar-kit?kit=${(created as { id: string }).id}`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-3 px-3 py-3 pb-24 sm:space-y-4 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
      <PageSEO
        title="Biblioteca de Kits — Seus kits salvos e templates do sistema"
        description="Acesse seu banco pessoal de kits e clone templates curados pelo sistema para acelerar a montagem de propostas."
        path="/meus-kits"
        noIndex
      />

      {/* Header */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1
            data-testid="page-title-kits"
            className="flex items-center gap-2 font-display text-3xl font-bold tracking-tight"
          >
            <Library className="h-7 w-7 text-primary" />
            Biblioteca de Kits
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acesse seus kits salvos ou clone um template do sistema para acelerar sua rotina.
          </p>
        </div>
        <Button onClick={() => navigate('/montar-kit')} className="gap-2">
          <Plus className="h-4 w-4" /> Montar novo kit
        </Button>
      </div>

      <KitLibraryStats kits={myKits} />

      {compareEnabled && (
        <KitCompareBar
          count={compareIds.length}
          onClear={() => setCompareIds([])}
          onCompare={() => setCompareOpen(true)}
        />
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome, etiqueta ou categoria…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Filters */}
      <KitLibraryFilters
        tags={availableTags}
        colors={tab === 'mine' || tab === 'favorites' ? availableColors : []}
        selectedTag={selectedTag}
        selectedColor={selectedColor}
        sort={sort}
        onTagChange={setSelectedTag}
        onColorChange={setSelectedColor}
        onSortChange={setSort}
        showUsageSort={tab === 'suggested'}
        showLastUsedSort={tab === 'mine' || tab === 'favorites'}
      />

      {(tab === 'mine' || tab === 'favorites') && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" aria-label="Filtrar kits por status">
            {(
              [
                ['all', 'Todos'],
                ['draft', 'Rascunhos'],
                ['ready', 'Prontos'],
                ['archived', 'Arquivados'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={statusFilter === value ? 'default' : 'outline'}
                onClick={() => setStatusFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex rounded-md border p-1" aria-label="Modo de visualização">
            <Button
              type="button"
              size="icon"
              variant={view === 'grid' ? 'default' : 'ghost'}
              onClick={() => setView('grid')}
              aria-label="Visualização em grade"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={view === 'list' ? 'default' : 'ghost'}
              onClick={() => setView('list')}
              aria-label="Visualização em lista"
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {tab === 'suggested' && (
        <KitCategoryChips
          categories={availableCategories}
          selected={selectedCategory}
          onSelect={setSelectedCategory}
        />
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <TabsList>
          <TabsTrigger value="mine" className="gap-2">
            <Library className="h-4 w-4" /> Meus Kits
            <span className="ml-1 text-[10px] opacity-60">({myKits.length})</span>
          </TabsTrigger>
          <TabsTrigger value="suggested" className="gap-2">
            <Sparkles className="h-4 w-4" /> Sugeridos
            <span className="ml-1 text-[10px] opacity-60">({templates.length})</span>
          </TabsTrigger>
          <TabsTrigger value="favorites" className="gap-2">
            <Star className="h-4 w-4" /> Favoritos
            <span className="ml-1 text-[10px] opacity-60">
              ({myKits.filter((k) => k.is_favorite).length})
            </span>
          </TabsTrigger>
        </TabsList>

        {/* MINE */}
        <TabsContent value="mine" className="space-y-4">
          {mineError ? (
            <LoadErrorState message="Não foi possível carregar seus kits." onRetry={refetchMine} />
          ) : loadingMine ? (
            <KitCardSkeletonGrid count={8} />
          ) : !pinnedKit && filteredMine.length === 0 ? (
            <EmptyState
              icon={<Library className="h-10 w-10" />}
              title={
                q || selectedTag || selectedColor || statusFilter !== 'all'
                  ? 'Nenhum kit encontrado'
                  : 'Você ainda não criou kits'
              }
              description={
                q || selectedTag || selectedColor || statusFilter !== 'all'
                  ? 'Tente ajustar os filtros ou a busca.'
                  : 'Comece montando o seu primeiro kit personalizado ou explore os templates do sistema.'
              }
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={() => navigate('/montar-kit')} className="gap-2">
                    <Plus className="h-4 w-4" /> Montar kit
                  </Button>
                  <Button variant="outline" onClick={() => setTab('suggested')} className="gap-2">
                    <Sparkles className="h-4 w-4" /> Ver templates
                  </Button>
                </div>
              }
            />
          ) : (
            <>
              {pinnedKit && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Pin className="h-3.5 w-3.5 text-primary" />
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Kit em destaque
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <KitCard
                      key={pinnedKit.id}
                      variant="mine"
                      data={toCard(pinnedKit)}
                      onEdit={() => navigate(`/montar-kit?kit=${pinnedKit.id}`)}
                      onDuplicate={() => handleDuplicate(pinnedKit)}
                      isBusy={duplicateMutation.isPending}
                      onDelete={() => setDeleteId(pinnedKit.id)}
                      onToggleFavorite={() =>
                        favoriteMutation.mutate({ id: pinnedKit.id, value: !pinnedKit.is_favorite })
                      }
                      onTogglePin={() => togglePinned(pinnedKit.id, false)}
                      selectable
                      selected={compareIds.includes(pinnedKit.id)}
                      onToggleSelect={() => toggleCompare(pinnedKit.id)}
                      onToggleArchive={() =>
                        archiveMutation.mutate({
                          id: pinnedKit.id,
                          archived: pinnedKit.status !== 'archived',
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {filteredMine.length > 0 && (
                <div
                  className={cn(
                    'grid grid-cols-1 gap-4',
                    view === 'grid' && 'sm:grid-cols-2 lg:grid-cols-3',
                  )}
                >
                  {filteredMine.map((k) => (
                    <KitCard
                      key={k.id}
                      variant="mine"
                      data={toCard(k)}
                      onEdit={() => navigate(`/montar-kit?kit=${k.id}`)}
                      onDuplicate={() => handleDuplicate(k)}
                      isBusy={duplicateMutation.isPending}
                      onDelete={() => setDeleteId(k.id)}
                      onToggleFavorite={() =>
                        favoriteMutation.mutate({ id: k.id, value: !k.is_favorite })
                      }
                      onTogglePin={() => togglePinned(k.id, true)}
                      selectable
                      selected={compareIds.includes(k.id)}
                      onToggleSelect={() => toggleCompare(k.id)}
                      onToggleArchive={() =>
                        archiveMutation.mutate({ id: k.id, archived: k.status !== 'archived' })
                      }
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </TabsContent>

        {/* SUGGESTED */}
        <TabsContent value="suggested">
          {templatesError ? (
            <LoadErrorState
              message="Não foi possível carregar os templates do sistema."
              onRetry={refetchTemplates}
            />
          ) : loadingTemplates ? (
            <KitCardSkeletonGrid count={8} />
          ) : filteredTpls.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-10 w-10" />}
              title="Nenhum template encontrado"
              description="Tente outra busca ou aguarde novos templates do sistema."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTpls.map((t) => (
                <KitCard
                  key={t.id}
                  variant="template"
                  data={tplToCard(t)}
                  isBusy={isCloning}
                  onUseTemplate={() => setPreviewTemplate(t)}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* FAVORITES */}
        <TabsContent value="favorites">
          {mineError ? (
            <LoadErrorState
              message="Não foi possível carregar seus favoritos."
              onRetry={refetchMine}
            />
          ) : filteredFavs.length === 0 ? (
            <EmptyState
              icon={<Star className="h-10 w-10" />}
              title={
                statusFilter !== 'all' ? 'Nenhum favorito neste filtro' : 'Sem favoritos ainda'
              }
              description={
                statusFilter !== 'all'
                  ? 'Tente outro status ou volte para "Todos".'
                  : 'Marque seus kits favoritos com a estrela para acessá-los rapidamente.'
              }
            />
          ) : (
            <div
              className={cn(
                'grid grid-cols-1 gap-4',
                view === 'grid' && 'sm:grid-cols-2 lg:grid-cols-3',
              )}
            >
              {filteredFavs.map((k) => (
                <KitCard
                  key={k.id}
                  variant="mine"
                  data={toCard(k)}
                  onEdit={() => navigate(`/montar-kit?kit=${k.id}`)}
                  onDuplicate={() => handleDuplicate(k)}
                  isBusy={duplicateMutation.isPending}
                  onDelete={() => setDeleteId(k.id)}
                  onToggleFavorite={() =>
                    favoriteMutation.mutate({ id: k.id, value: !k.is_favorite })
                  }
                  onTogglePin={() => togglePinned(k.id, !k.is_pinned)}
                  selectable
                  selected={compareIds.includes(k.id)}
                  onToggleSelect={() => toggleCompare(k.id)}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Preview template */}
      <KitTemplatePreviewDialog
        template={previewTemplate}
        allTemplates={templates}
        open={!!previewTemplate}
        onOpenChange={(o) => !o && setPreviewTemplate(null)}
        onClone={() => previewTemplate && handleClone(previewTemplate)}
        onSelectRelated={(t) => setPreviewTemplate(t)}
        isCloning={isCloning}
      />

      <KitComparisonDialog open={compareOpen} onOpenChange={setCompareOpen} kits={selectedKits} />

      {/* Delete dialog */}
      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
        variant="destructive"
        title="Excluir kit?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={() => {
          if (deleteId) deleteMutation.mutate(deleteId);
        }}
        testId="kit-library-delete-dialog"
      />
    </div>
  );
}

function LoadErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card role="alert" className="border-destructive/30 bg-destructive/5">
      <CardContent className="flex flex-col items-start gap-2 p-5 text-sm">
        <AlertTriangle className="h-5 w-5 text-destructive" />
        <p className="font-medium">{message}</p>
        <p className="text-muted-foreground">
          Nenhum resultado vazio será exibido enquanto o carregamento não puder ser confirmado.
        </p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar novamente
        </Button>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-3 py-16 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/60 text-muted-foreground">
          {icon}
        </div>
        <h3 className="font-display text-lg font-semibold">{title}</h3>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p>
        {action && <div className="pt-2">{action}</div>}
      </CardContent>
    </Card>
  );
}
