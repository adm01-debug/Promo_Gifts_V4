/**
 * Coleções B2B da Promo (tabelas `b2b_collections` + `b2b_collection_products`).
 *
 * Distintas de `collections` (coleção pessoal do vendedor, ver useExternalCollections.ts):
 * aqui ficam as coleções comerciais curadas (Natal, Kit Corporativo, Eco...) e as 3
 * dinâmicas mantidas pelo cron `sync-dynamic-collections` (fn_sync_dynamic_collections).
 *
 * Permissões (RLS, não alteradas): SELECT para membro da organização; INSERT/UPDATE/DELETE só
 * owner/admin (`is_org_owner_or_admin`). Escrita negada pela RLS devolve 0 linhas sem erro, por isso
 * as mutações usam `.select('id')` e tratam 0 linhas como falha explícita.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';

export const B2B_COLLECTIONS_KEY = ['b2b-collections'] as const;
export const B2B_COLLECTION_PRODUCTS_PAGE_SIZE = 48;

/**
 * Coleções cujos produtos são mantidos pelo cron diário `fn_sync_dynamic_collections`, que usa
 * estes UUIDs fixos. Edição manual de produtos e exclusão ficam bloqueadas na UI: o sync
 * desfaria a edição e, se a coleção fosse recriada com outro id, pararia em silêncio.
 */
export const DYNAMIC_B2B_COLLECTION_IDS: ReadonlySet<string> = new Set([
  'a1b2c3d4-0001-0000-0000-000000000001', // Novidades
  'a1b2c3d4-0002-0000-0000-000000000002', // Liquidação
  'be449327-bb3c-4382-a564-f6151e63c410', // Linha Têxtil
]);

export function isDynamicB2bCollection(id: string): boolean {
  return DYNAMIC_B2B_COLLECTION_IDS.has(id);
}

export class B2bWriteDeniedError extends Error {
  constructor() {
    super('Alteração não aplicada: sem permissão (apenas owner/admin) ou registro inexistente.');
    this.name = 'B2bWriteDeniedError';
  }
}

export interface B2bCollection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_public: boolean;
  is_featured: boolean;
  display_order: number;
  product_count: number;
}

export interface B2bCollectionProduct {
  /** id da linha de vínculo (b2b_collection_products.id) */
  linkId: string;
  productId: string;
  displayOrder: number;
  name: string;
  sku: string;
  imageUrl: string | null;
}

export interface B2bCollectionProductsPage {
  items: B2bCollectionProduct[];
  total: number;
}

interface CollectionRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_public: boolean | null;
  is_featured: boolean | null;
  display_order: number | null;
  b2b_collection_products?: Array<{ count: number }> | null;
}

export function mapB2bCollection(row: CollectionRow): B2bCollection {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    image_url: row.image_url,
    is_public: row.is_public ?? false,
    is_featured: row.is_featured ?? false,
    display_order: row.display_order ?? 0,
    product_count: row.b2b_collection_products?.[0]?.count ?? 0,
  };
}

const COLLECTION_COLUMNS =
  'id,name,slug,description,image_url,is_public,is_featured,display_order,b2b_collection_products(count)';

/** Lista as coleções B2B; quem não é admin só vê as públicas. */
export function useB2bCollections(includeHidden: boolean) {
  return useQuery({
    queryKey: [...B2B_COLLECTIONS_KEY, 'list', includeHidden],
    queryFn: async (): Promise<B2bCollection[]> => {
      let query = supabase.from('b2b_collections').select(COLLECTION_COLUMNS);
      if (!includeHidden) query = query.eq('is_public', true);
      const { data, error } = await query
        .order('is_featured', { ascending: false })
        .order('display_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as unknown as CollectionRow[]).map(mapB2bCollection);
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useB2bCollectionBySlug(slug: string | undefined) {
  return useQuery({
    queryKey: [...B2B_COLLECTIONS_KEY, 'slug', slug],
    queryFn: async (): Promise<B2bCollection | null> => {
      const { data, error } = await supabase
        .from('b2b_collections')
        .select(COLLECTION_COLUMNS)
        .eq('slug', slug ?? '')
        .maybeSingle();
      if (error) throw error;
      return data ? mapB2bCollection(data as unknown as CollectionRow) : null;
    },
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
}

interface ProductLinkRow {
  id: string;
  product_id: string;
  display_order: number | null;
  products: {
    id: string;
    name: string;
    sku: string;
    primary_image_url: string | null;
  } | null;
}

/** Produtos ativos de uma coleção, ordenados por display_order e paginados. */
export function useB2bCollectionProducts(collectionId: string | undefined, page: number) {
  return useQuery({
    queryKey: [...B2B_COLLECTIONS_KEY, 'products', collectionId, page],
    queryFn: async (): Promise<B2bCollectionProductsPage> => {
      const from = page * B2B_COLLECTION_PRODUCTS_PAGE_SIZE;
      const to = from + B2B_COLLECTION_PRODUCTS_PAGE_SIZE - 1;
      const { data, error, count } = await supabase
        .from('b2b_collection_products')
        .select(
          'id,product_id,display_order,products!inner(id,name,sku,primary_image_url,is_active)',
          {
            count: 'exact',
          },
        )
        .eq('b2b_collection_id', collectionId ?? '')
        .eq('products.is_active', true)
        .order('display_order', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw error;
      const items = ((data ?? []) as unknown as ProductLinkRow[])
        .filter((r) => r.products)
        .map((r) => ({
          linkId: r.id,
          productId: r.product_id,
          displayOrder: r.display_order ?? 0,
          name: r.products!.name,
          sku: r.products!.sku,
          imageUrl: r.products!.primary_image_url,
        }));
      return { items, total: count ?? items.length };
    },
    enabled: !!collectionId,
    staleTime: 2 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
}

/** Slug válido: minúsculas, números e hífen. */
export function slugifyCollectionName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Primeiro slug livre: `base`, depois `base-2`, `base-3`... (b2b_collections.slug não tem UNIQUE). */
export function pickUniqueSlug(base: string, taken: Iterable<string | null | undefined>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export interface B2bCollectionInput {
  name: string;
  description?: string | null;
  is_public: boolean;
  is_featured: boolean;
}

/** Mutações de gestão (owner/admin). Cada uma invalida o cache `b2b-collections`. */
export function useB2bCollectionMutations(organizationId: string | null | undefined) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: [...B2B_COLLECTIONS_KEY] });
  const onError = (error: unknown) =>
    toast.error('Operação não pôde ser concluída', { description: sanitizeError(error) });

  const createCollection = useMutation({
    mutationFn: async (input: B2bCollectionInput) => {
      if (!organizationId) throw new Error('Organização não identificada.');
      const baseSlug = slugifyCollectionName(input.name);
      if (!baseSlug) throw new Error('Informe um nome válido.');
      // Sem UNIQUE no banco: slug repetido faria a página de detalhe (maybeSingle) falhar.
      const { data: existing, error: slugError } = await supabase
        .from('b2b_collections')
        .select('slug')
        .like('slug', `${baseSlug}%`);
      if (slugError) throw slugError;
      const slug = pickUniqueSlug(
        baseSlug,
        ((existing ?? []) as Array<{ slug?: string | null }>).map((r) => r.slug),
      );
      const { data, error } = await supabase
        .from('b2b_collections')
        .insert({
          name: input.name.trim(),
          slug,
          description: input.description?.trim() || null,
          is_public: input.is_public,
          is_featured: input.is_featured,
          organization_id: organizationId,
        })
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new B2bWriteDeniedError();
    },
    onSuccess: () => {
      invalidate();
      toast.success('Coleção criada');
    },
    onError,
  });

  const updateCollection = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<B2bCollectionInput> }) => {
      const patch: Partial<B2bCollectionInput> = { ...input };
      if (patch.name !== undefined) patch.name = patch.name.trim();
      if (patch.name === '') throw new Error('Informe um nome válido.');
      const { data, error } = await supabase
        .from('b2b_collections')
        .update(patch)
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new B2bWriteDeniedError();
    },
    onSuccess: () => {
      invalidate();
      toast.success('Coleção atualizada');
    },
    onError,
  });

  const deleteCollection = useMutation({
    mutationFn: async (id: string) => {
      if (isDynamicB2bCollection(id)) {
        throw new Error('Coleção dinâmica (sincronizada diariamente) não pode ser excluída.');
      }
      const { data, error } = await supabase
        .from('b2b_collections')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new B2bWriteDeniedError();
    },
    onSuccess: () => {
      invalidate();
      toast.success('Coleção excluída');
    },
    onError,
  });

  const addProduct = useMutation({
    mutationFn: async ({
      collectionId,
      productId,
    }: {
      collectionId: string;
      productId: string;
    }) => {
      if (isDynamicB2bCollection(collectionId)) {
        throw new Error('Coleção dinâmica: os produtos são sincronizados diariamente.');
      }
      const { data: last, error: lastError } = await supabase
        .from('b2b_collection_products')
        .select('display_order')
        .eq('b2b_collection_id', collectionId)
        .order('display_order', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastError) throw lastError;
      const { data, error } = await supabase
        .from('b2b_collection_products')
        .upsert(
          {
            b2b_collection_id: collectionId,
            product_id: productId,
            display_order: (last?.display_order ?? 0) + 1,
          },
          { onConflict: 'b2b_collection_id,product_id', ignoreDuplicates: true },
        )
        .select('id');
      if (error) throw error;
      // ignoreDuplicates: produto já presente devolve 0 linhas, sem erro.
      return (data?.length ?? 0) > 0;
    },
    onSuccess: (inserted) => {
      invalidate();
      if (inserted) toast.success('Produto adicionado à coleção');
      else toast.info('Este produto já está na coleção');
    },
    onError,
  });

  const removeProduct = useMutation({
    mutationFn: async ({ collectionId, linkId }: { collectionId: string; linkId: string }) => {
      if (isDynamicB2bCollection(collectionId)) {
        throw new Error('Coleção dinâmica: os produtos são sincronizados diariamente.');
      }
      const { data, error } = await supabase
        .from('b2b_collection_products')
        .delete()
        .eq('id', linkId)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new B2bWriteDeniedError();
    },
    onSuccess: () => {
      invalidate();
      toast.success('Produto removido da coleção');
    },
    onError,
  });

  return { createCollection, updateCollection, deleteCollection, addProduct, removeProduct };
}
