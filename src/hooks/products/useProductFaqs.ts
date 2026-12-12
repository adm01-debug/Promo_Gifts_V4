import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { FaqPayload, FaqRow } from '@/components/admin/faqs/faqModel';

/**
 * FAQs (`public.product_faqs`). Leitura pública só de `is_active = true` (policy
 * `product_faqs_public_read`); escrita e leitura de inativas só admin+ (migration 20261209040003).
 */
export const FAQ_KEYS = {
  admin: ['admin-product-faqs'] as const,
  pdp: (productId: string, categoryId: string | null) =>
    ['pdp-product-faqs', productId, categoryId] as const,
};

const FAQ_COLUMNS =
  'id, question, answer, faq_scope, product_id, category_id, keywords, display_order, is_featured, is_active';

export interface AdminFaq extends FaqRow {
  targetLabel: string | null;
}

/** FAQs que a página do produto mostra: as do produto, as da categoria dele e as gerais. */
export function useProductFaqs(productId: string | undefined, categoryId: string | null) {
  return useQuery({
    queryKey: FAQ_KEYS.pdp(productId ?? '', categoryId),
    enabled: Boolean(productId),
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<FaqRow[]> => {
      // Escopos sem alvo (geral, personalização, frete, pagamento) valem para qualquer produto.
      const filters = [
        `product_id.eq.${productId}`,
        'faq_scope.in.(general,personalization,shipping,payment)',
      ];
      if (categoryId) filters.push(`and(faq_scope.eq.category,category_id.eq.${categoryId})`);
      const { data, error } = await supabase
        .from('product_faqs')
        .select(FAQ_COLUMNS)
        .eq('is_active', true)
        .or(filters.join(','))
        .order('display_order', { ascending: true })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAdminFaqs() {
  return useQuery({
    queryKey: FAQ_KEYS.admin,
    staleTime: 60_000,
    queryFn: async (): Promise<AdminFaq[]> => {
      const { data, error } = await supabase
        .from('product_faqs')
        .select(FAQ_COLUMNS)
        .order('display_order', { ascending: true })
        .order('question', { ascending: true })
        .limit(1000);
      if (error) throw error;
      const rows = data ?? [];

      const productIds = [...new Set(rows.map((r) => r.product_id).filter((id): id is string => !!id))];
      const categoryIds = [...new Set(rows.map((r) => r.category_id).filter((id): id is string => !!id))];
      const [products, categories] = await Promise.all([
        productIds.length
          ? supabase.from('products').select('id, name').in('id', productIds)
          : Promise.resolve({ data: [], error: null }),
        categoryIds.length
          ? supabase.from('categories').select('id, name').in('id', categoryIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (products.error) throw products.error;
      if (categories.error) throw categories.error;
      const names = new Map<string, string>([
        ...(products.data ?? []).map((p) => [p.id, p.name] as [string, string]),
        ...(categories.data ?? []).map((c) => [c.id, c.name] as [string, string]),
      ]);

      return rows.map((r) => ({
        ...r,
        targetLabel: names.get(r.product_id ?? r.category_id ?? '') ?? null,
      }));
    },
  });
}

export function useSaveFaq() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id?: string; payload: FaqPayload }) => {
      const query = vars.id
        ? supabase.from('product_faqs').update(vars.payload).eq('id', vars.id)
        : supabase.from('product_faqs').insert(vars.payload);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.id ? 'FAQ atualizada.' : 'FAQ criada.');
      void queryClient.invalidateQueries({ queryKey: FAQ_KEYS.admin });
      void queryClient.invalidateQueries({ queryKey: ['pdp-product-faqs'] });
    },
    onError: (error: Error) => {
      toast.error('Não foi possível salvar a FAQ.', { description: sanitizeError(error) });
    },
  });
}

export function useUpdateFaqFlags() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: string; changes: { is_active?: boolean; is_featured?: boolean } }) => {
      const { error } = await supabase.from('product_faqs').update(vars.changes).eq('id', vars.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FAQ_KEYS.admin });
      void queryClient.invalidateQueries({ queryKey: ['pdp-product-faqs'] });
    },
    onError: (error: Error) => {
      toast.error('Não foi possível alterar a FAQ.', { description: sanitizeError(error) });
    },
  });
}
