import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { untypedFrom } from '@/lib/supabase-untyped';
import { sanitizeError } from '@/lib/security/sanitize-error';

/**
 * Grupos de produtos similares entre fornecedores (`product_similarity_groups` e
 * `product_similarity_group_members`). A escrita exige admin+ (migration 20261209040002); os triggers
 * do banco recalculam os pares 'similar' de `product_relationships` a cada mudança.
 */
export const SIMILARITY_KEYS = {
  groups: ['admin-similarity-groups'] as const,
  members: (groupId: string) => ['admin-similarity-members', groupId] as const,
  search: (term: string) => ['admin-similarity-product-search', term] as const,
};

export interface SimilarityGroup {
  id: string;
  name: string;
  materialFamily: string;
  capacityBand: string;
  isActive: boolean;
  matchSource: string;
  notes: string | null;
  memberCount: number;
}

interface GroupRow {
  id: string;
  name: string;
  material_family: string;
  capacity_band: string;
  is_active: boolean;
  match_source: string;
  notes: string | null;
  product_similarity_group_members: Array<{ count: number }> | null;
}

export interface SimilarityMember {
  id: string;
  productId: string;
  productName: string | null;
  skuPromo: string | null;
  supplierName: string | null;
  similarityScore: number;
  isReference: boolean;
  matchSource: string;
}

export interface ProductSearchHit {
  id: string;
  name: string;
  skuPromo: string;
}

export interface SimilaritySummary {
  groups: SimilarityGroup[];
  activeGroups: number;
  inactiveGroups: number;
  totalMembers: number;
}

export function summarizeGroups(groups: SimilarityGroup[]): SimilaritySummary {
  return {
    groups,
    activeGroups: groups.filter((g) => g.isActive).length,
    inactiveGroups: groups.filter((g) => !g.isActive).length,
    totalMembers: groups.reduce((sum, g) => sum + g.memberCount, 0),
  };
}

export function filterGroups(
  groups: SimilarityGroup[],
  term: string,
  materialFamily: string | null,
): SimilarityGroup[] {
  const needle = term.trim().toLowerCase();
  return groups.filter(
    (g) =>
      (materialFamily === null || g.materialFamily === materialFamily) &&
      (needle === '' || g.name.toLowerCase().includes(needle)),
  );
}

/** Escapa os caracteres que mudam o significado de um termo dentro de `.or()`/`ilike` do PostgREST. */
export function escapeSearchTerm(raw: string): string {
  return raw
    .trim()
    .replace(/[\\%_]/g, (c) => `\\${c}`)
    .replace(/[,()*]/g, ' ')
    .trim();
}

export function useSimilarityGroups() {
  return useQuery({
    queryKey: SIMILARITY_KEYS.groups,
    staleTime: 60_000,
    queryFn: async (): Promise<SimilaritySummary> => {
      // O embed `(count)` estoura a inferência de tipos do client tipado (TS2589): leitura via untypedFrom.
      const { data, error } = await untypedFrom<GroupRow>('product_similarity_groups')
        .select(
          'id, name, material_family, capacity_band, is_active, match_source, notes, product_similarity_group_members(count)',
        )
        .order('name', { ascending: true })
        .limit(1000)
        .returns<GroupRow[]>();
      if (error) throw error;
      return summarizeGroups(
        (data ?? []).map((g) => ({
          id: g.id,
          name: g.name,
          materialFamily: g.material_family,
          capacityBand: g.capacity_band,
          isActive: g.is_active,
          matchSource: g.match_source,
          notes: g.notes,
          memberCount: g.product_similarity_group_members?.[0]?.count ?? 0,
        })),
      );
    },
  });
}

export function useSimilarityMembers(groupId: string | null) {
  return useQuery({
    queryKey: SIMILARITY_KEYS.members(groupId ?? ''),
    enabled: groupId !== null,
    staleTime: 30_000,
    queryFn: async (): Promise<SimilarityMember[]> => {
      const { data, error } = await supabase
        .from('product_similarity_group_members')
        .select('id, product_id, supplier_id, similarity_score, is_reference_product, match_source')
        .eq('group_id', groupId!)
        .order('is_reference_product', { ascending: false })
        .order('similarity_score', { ascending: false })
        .limit(1000);
      if (error) throw error;
      const rows = data ?? [];

      const productIds = [...new Set(rows.map((r) => r.product_id))];
      const supplierIds = [...new Set(rows.map((r) => r.supplier_id))];
      const [products, suppliers] = await Promise.all([
        productIds.length
          ? supabase.from('products').select('id, name, sku_promo').in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        supplierIds.length
          ? supabase.from('suppliers').select('id, name').in('id', supplierIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (products.error) throw products.error;
      if (suppliers.error) throw suppliers.error;
      const productById = new Map((products.data ?? []).map((p) => [p.id, p]));
      const supplierById = new Map((suppliers.data ?? []).map((s) => [s.id, s.name]));

      return rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        productName: productById.get(r.product_id)?.name ?? null,
        skuPromo: productById.get(r.product_id)?.sku_promo ?? null,
        supplierName: supplierById.get(r.supplier_id) ?? null,
        similarityScore: r.similarity_score,
        isReference: r.is_reference_product,
        matchSource: r.match_source,
      }));
    },
  });
}

/** Busca de produto ativo por SKU ou nome para incluir manualmente num grupo. */
export function useSimilarityProductSearch(term: string) {
  const clean = escapeSearchTerm(term);
  return useQuery({
    queryKey: SIMILARITY_KEYS.search(clean),
    enabled: clean.length >= 2,
    staleTime: 30_000,
    queryFn: async (): Promise<ProductSearchHit[]> => {
      const { data, error } = await supabase
        .from('products')
        .select('id, name, sku_promo')
        .eq('is_active', true)
        .or(`name.ilike.%${clean}%,sku_promo.ilike.%${clean}%`)
        .order('name', { ascending: true })
        .limit(8);
      if (error) throw error;
      return (data ?? []).map((p) => ({ id: p.id, name: p.name, skuPromo: p.sku_promo }));
    },
  });
}

function useInvalidate(groupId?: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: SIMILARITY_KEYS.groups });
    if (groupId) void queryClient.invalidateQueries({ queryKey: SIMILARITY_KEYS.members(groupId) });
  };
}

function onError(message: string) {
  return (error: Error) => toast.error(message, { description: sanitizeError(error) });
}

export function useToggleSimilarityGroup() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (vars: { groupId: string; isActive: boolean }) => {
      const { error } = await supabase
        .from('product_similarity_groups')
        .update({ is_active: vars.isActive })
        .eq('id', vars.groupId);
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.isActive ? 'Grupo ativado.' : 'Grupo desativado.');
      invalidate();
    },
    onError: onError('Não foi possível alterar o grupo.'),
  });
}

export function useRemoveSimilarityMember(groupId: string) {
  const invalidate = useInvalidate(groupId);
  return useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase
        .from('product_similarity_group_members')
        .delete()
        .eq('id', memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Produto removido do grupo.');
      invalidate();
    },
    onError: onError('Não foi possível remover o produto.'),
  });
}

/** Marca um único produto de referência por grupo. */
export function useSetReferenceMember(groupId: string) {
  const invalidate = useInvalidate(groupId);
  return useMutation({
    mutationFn: async (memberId: string) => {
      const clear = await supabase
        .from('product_similarity_group_members')
        .update({ is_reference_product: false })
        .eq('group_id', groupId)
        .eq('is_reference_product', true);
      if (clear.error) throw clear.error;
      const set = await supabase
        .from('product_similarity_group_members')
        .update({ is_reference_product: true })
        .eq('id', memberId);
      if (set.error) throw set.error;
    },
    onSuccess: () => {
      toast.success('Produto de referência atualizado.');
      invalidate();
    },
    onError: onError('Não foi possível marcar a referência.'),
  });
}

/** Inclui um produto à mão; o trigger do banco fixa o fornecedor real do produto. */
export function useAddSimilarityMember(groupId: string) {
  const invalidate = useInvalidate(groupId);
  return useMutation({
    mutationFn: async (productId: string) => {
      // `supplier_id` é obrigatório no tipo; o trigger trg_validate_member_supplier o sobrescreve.
      const { data: product, error: lookupError } = await supabase
        .from('products')
        .select('supplier_id')
        .eq('id', productId)
        .single();
      if (lookupError) throw lookupError;
      const { error } = await supabase.from('product_similarity_group_members').insert({
        group_id: groupId,
        product_id: productId,
        supplier_id: product.supplier_id,
        match_source: 'manual',
        similarity_score: 1,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Produto incluído no grupo.');
      invalidate();
    },
    onError: onError('Não foi possível incluir o produto.'),
  });
}
