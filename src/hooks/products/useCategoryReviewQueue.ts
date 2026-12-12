import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import { useAuditLog } from '@/hooks/admin';
import { sanitizeError } from '@/lib/security/sanitize-error';

/**
 * Fila "Categoria a revisar" (etapa 5b da padronização de categorias).
 *
 * Lista produtos ativos sem categoria ou parados em categoria-mãe (categoria
 * com subcategoria ativa) pela RPC `fn_produtos_categoria_a_revisar`
 * (migration 20261208220000, só admin). A gravação usa a RPC `fn_definir_categoria_produto`
 * (mesma migration, só admin): grava `products.category_id` e a categoria principal em
 * `product_category_assignments` (o gatilho `trg_sync_category_assignment` não troca a principal
 * de quem já tem uma), mais o registro em `audit_log`. `trg_aa_capture_manual_edits` trava
 * `category_id` como edição de pessoa.
 */

export const CATEGORY_REVIEW_PAGE_SIZE = 50;

export interface CategoryReviewItem {
  productId: string;
  sku: string | null;
  name: string | null;
  supplierName: string | null;
  imageUrl: string | null;
  categoryId: string | null;
  categoryPath: string | null;
  subcategoryCount: number;
}

export interface CategoryReviewPage {
  items: CategoryReviewItem[];
  total: number;
}

export interface CategoryReviewFilters {
  supplierId: string | null;
  search: string;
  page: number;
}

interface RpcRow {
  product_id: string;
  sku: string | null;
  nome: string | null;
  fornecedor: string | null;
  imagem: string | null;
  categoria_id: string | null;
  categoria_caminho: string | null;
  qtd_subcategorias: number | null;
  total: number | string | null;
}

export interface ReviewCategory {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
}

export interface ReviewCategoryTree {
  /** Categorias ativas sem filha ativa, ordenadas pelo caminho. */
  finals: ReviewCategory[];
  /** Finais que ficam embaixo de `categoryId`; sem categoria → todas as finais. */
  finalsUnder: (categoryId: string | null) => ReviewCategory[];
}

export const CATEGORY_REVIEW_KEYS = {
  all: ['category-review'] as const,
  queue: (f: CategoryReviewFilters) => ['category-review', 'queue', f] as const,
  categories: ['category-review', 'categories'] as const,
  suppliers: ['category-review', 'suppliers'] as const,
};

export function useCategoryReviewQueue(filters: CategoryReviewFilters) {
  return useQuery({
    queryKey: CATEGORY_REVIEW_KEYS.queue(filters),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<CategoryReviewPage> => {
      const search = filters.search.trim();
      const { data, error } = await untypedRpc('fn_produtos_categoria_a_revisar', {
        p_fornecedor: filters.supplierId,
        p_busca: search === '' ? null : search,
        p_limite: CATEGORY_REVIEW_PAGE_SIZE,
        p_offset: filters.page * CATEGORY_REVIEW_PAGE_SIZE,
      });
      if (error) throw error;
      const rows = (data ?? []) as RpcRow[];
      return {
        total: rows.length > 0 ? Number(rows[0].total ?? 0) : 0,
        items: rows.map((r) => ({
          productId: r.product_id,
          sku: r.sku,
          name: r.nome,
          supplierName: r.fornecedor,
          imageUrl: r.imagem,
          categoryId: r.categoria_id,
          categoryPath: r.categoria_caminho,
          subcategoryCount: r.qtd_subcategorias ?? 0,
        })),
      };
    },
  });
}

export function buildCategoryTree(
  rows: {
    id: string;
    name: string;
    parent_id: string | null;
    full_path_readable: string | null;
    is_active: boolean;
  }[],
): ReviewCategoryTree {
  const active = rows.filter((r) => r.is_active);
  const parentOf = new Map(rows.map((r) => [r.id, r.parent_id]));
  const withActiveChild = new Set(
    active.map((r) => r.parent_id).filter((id): id is string => Boolean(id)),
  );
  const finals = active
    .filter((r) => !withActiveChild.has(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      parentId: r.parent_id,
      path: r.full_path_readable ?? r.name,
    }))
    .sort((a, b) => a.path.localeCompare(b.path, 'pt-BR'));

  const isUnder = (id: string, ancestorId: string): boolean => {
    const seen = new Set<string>();
    let cur = parentOf.get(id) ?? null;
    while (cur && !seen.has(cur)) {
      if (cur === ancestorId) return true;
      seen.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
    return false;
  };

  return {
    finals,
    finalsUnder: (categoryId) =>
      categoryId ? finals.filter((f) => isUnder(f.id, categoryId)) : finals,
  };
}

export function useReviewCategories() {
  return useQuery({
    queryKey: CATEGORY_REVIEW_KEYS.categories,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<ReviewCategoryTree> => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, parent_id, full_path_readable, is_active')
        .is('deleted_at', null);
      if (error) throw error;
      return buildCategoryTree(data ?? []);
    },
  });
}

export function useReviewSuppliers() {
  return useQuery({
    queryKey: CATEGORY_REVIEW_KEYS.suppliers,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      const { data, error } = await supabase
        .from('suppliers')
        .select('id, name')
        .eq('active', true)
        .order('name');
      if (error) throw error;
      return (data ?? []).filter((s): s is { id: string; name: string } => Boolean(s.name));
    },
  });
}

export interface SaveCategoryVars {
  productId: string;
  oldCategoryId: string | null;
  newCategoryId: string;
}

export function useSaveProductCategory() {
  const queryClient = useQueryClient();
  const { logAction } = useAuditLog();

  return useMutation({
    mutationFn: async ({ productId, oldCategoryId, newCategoryId }: SaveCategoryVars) => {
      // RPC só de admin: grava category_id e a categoria principal em product_category_assignments
      // (o gatilho do banco não troca a principal quando o produto já tem uma).
      const { error } = await untypedRpc('fn_definir_categoria_produto', {
        p_product_id: productId,
        p_category_id: newCategoryId,
      });
      if (error) throw error;
      await logAction({
        action: 'UPDATE',
        entityType: 'products',
        entityId: productId,
        oldValues: { category_id: oldCategoryId },
        newValues: { category_id: newCategoryId },
      });
    },
    onSuccess: (_data, { productId }) => {
      // Tira o produto da página atual na hora; o refetch confirma com o banco.
      queryClient.setQueriesData<CategoryReviewPage>(
        { queryKey: [...CATEGORY_REVIEW_KEYS.all, 'queue'] },
        (old) =>
          old
            ? {
                total: Math.max(0, old.total - 1),
                items: old.items.filter((i) => i.productId !== productId),
              }
            : old,
      );
      void queryClient.invalidateQueries({ queryKey: [...CATEGORY_REVIEW_KEYS.all, 'queue'] });
      toast.success('Categoria salva. O produto saiu da fila.');
    },
    onError: (err) => {
      toast.error('Não foi possível salvar a categoria.', { description: sanitizeError(err) });
    },
  });
}
