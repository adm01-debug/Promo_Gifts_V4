/**
 * Curadoria admin de datas comemorativas:
 *  - `commemorative_date_colors`: cores (color_groups) que caracterizam cada data, com is_primary
 *    e match_score. Alimentam o filtro de catálogo por data.
 *  - `commemorative_date_exclusions`: produtos tirados da associação de uma data (reason obrigatório).
 *
 * Permissões (RLS, não alteradas): SELECT público; INSERT/UPDATE/DELETE só `is_admin_or_above`.
 * RLS negada em UPDATE/DELETE devolve 0 linhas sem erro: as mutações usam `.select('id')` e tratam
 * 0 linhas como falha explícita.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';

export const CURATION_KEY = ['commemorative-curation'] as const;
/** Chave raiz usada por useCommemorativeDates.ts (datas ativas/próximas/com cores). */
const PUBLIC_DATES_KEY = ['commemorative-dates'] as const;

export class CurationWriteDeniedError extends Error {
  constructor() {
    super('Alteração não aplicada: sem permissão (apenas admin) ou registro inexistente.');
    this.name = 'CurationWriteDeniedError';
  }
}

export interface CurationDate {
  id: string;
  name: string;
  slug: string;
  date_day: number | null;
  date_month: number | null;
  is_active: boolean;
}

export interface CurationColorGroup {
  id: string;
  name: string;
  hex_code: string | null;
}

export interface CurationDateColor {
  id: string;
  color_group_id: string;
  color_name: string;
  color_hex: string | null;
  is_primary: boolean;
  match_score: number;
}

export interface CurationExclusion {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string | null;
  product_sku: string | null;
  reason: string | null;
  created_at: string | null;
}

export function clampMatchScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function useCurationDates() {
  return useQuery({
    queryKey: [...CURATION_KEY, 'dates'],
    queryFn: async (): Promise<CurationDate[]> => {
      const { data, error } = await supabase
        .from('commemorative_dates')
        .select('id,name,slug,date_day,date_month,is_active')
        .order('date_month', { ascending: true })
        .order('date_day', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((d) => ({ ...d, is_active: d.is_active ?? false }));
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useCurationColorGroups() {
  return useQuery({
    queryKey: [...CURATION_KEY, 'color-groups'],
    queryFn: async (): Promise<CurationColorGroup[]> => {
      const { data, error } = await supabase
        .from('color_groups')
        .select('id,name,hex_code')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30 * 60 * 1000,
  });
}

export function useCurationDateColors(dateId: string | null) {
  return useQuery({
    queryKey: [...CURATION_KEY, 'colors', dateId],
    queryFn: async (): Promise<CurationDateColor[]> => {
      const { data, error } = await supabase
        .from('commemorative_date_colors')
        .select('id,color_group_id,is_primary,match_score')
        .eq('commemorative_date_id', dateId ?? '')
        .order('is_primary', { ascending: false })
        .order('match_score', { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      if (rows.length === 0) return [];
      // Sem embed: o join tipado com color_groups estoura a profundidade de tipos do supabase-js.
      const { data: groups, error: groupsError } = await supabase
        .from('color_groups')
        .select('id,name,hex_code')
        .in(
          'id',
          rows.map((r) => r.color_group_id),
        );
      if (groupsError) throw groupsError;
      const byId = new Map((groups ?? []).map((g) => [g.id, g]));
      return rows.map((r) => ({
        id: r.id,
        color_group_id: r.color_group_id,
        color_name: byId.get(r.color_group_id)?.name ?? '(cor removida)',
        color_hex: byId.get(r.color_group_id)?.hex_code ?? null,
        is_primary: r.is_primary ?? false,
        match_score: r.match_score ?? 0,
      }));
    },
    enabled: !!dateId,
    staleTime: 60 * 1000,
  });
}

export function useCurationExclusions(dateId: string | null) {
  return useQuery({
    queryKey: [...CURATION_KEY, 'exclusions', dateId],
    queryFn: async (): Promise<CurationExclusion[]> => {
      const { data, error } = await supabase
        .from('commemorative_date_exclusions')
        .select('id,product_id,variant_id,reason,created_at')
        .eq('commemorative_date_id', dateId ?? '')
        .order('created_at', { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const productIds = rows.flatMap((r) => (r.product_id ? [r.product_id] : []));
      const byId = new Map<string, { name: string; sku: string }>();
      if (productIds.length > 0) {
        const { data: products, error: productsError } = await supabase
          .from('products')
          .select('id,name,sku')
          .in('id', productIds);
        if (productsError) throw productsError;
        for (const p of products ?? []) byId.set(p.id, { name: p.name, sku: p.sku });
      }
      return rows.map((r) => ({
        id: r.id,
        product_id: r.product_id,
        variant_id: r.variant_id,
        product_name: r.product_id ? (byId.get(r.product_id)?.name ?? null) : null,
        product_sku: r.product_id ? (byId.get(r.product_id)?.sku ?? null) : null,
        reason: r.reason,
        created_at: r.created_at,
      }));
    },
    enabled: !!dateId,
    staleTime: 60 * 1000,
  });
}

export function useCurationMutations() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: CURATION_KEY });
    queryClient.invalidateQueries({ queryKey: PUBLIC_DATES_KEY });
  };
  const onError = (error: unknown) =>
    toast.error('Operação não pôde ser concluída', { description: sanitizeError(error) });

  const saveColor = useMutation({
    mutationFn: async (input: {
      dateId: string;
      colorGroupId: string;
      isPrimary: boolean;
      matchScore: number;
    }) => {
      const { data, error } = await supabase
        .from('commemorative_date_colors')
        .upsert(
          {
            commemorative_date_id: input.dateId,
            color_group_id: input.colorGroupId,
            is_primary: input.isPrimary,
            match_score: clampMatchScore(input.matchScore),
          },
          { onConflict: 'commemorative_date_id,color_group_id' },
        )
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new CurationWriteDeniedError();
    },
    onSuccess: () => {
      refresh();
      toast.success('Cor da data salva');
    },
    onError,
  });

  const removeColor = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('commemorative_date_colors')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new CurationWriteDeniedError();
    },
    onSuccess: () => {
      refresh();
      toast.success('Cor removida da data');
    },
    onError,
  });

  const addExclusion = useMutation({
    mutationFn: async (input: {
      dateId: string;
      productId: string;
      /** Só esta cor sai da data; sem ela, o produto inteiro. */
      variantId?: string | null;
      reason: string;
      userId: string | null;
    }) => {
      const reason = input.reason.trim();
      if (!reason) throw new Error('Informe o motivo da exclusão.');
      const { data, error } = await supabase
        .from('commemorative_date_exclusions')
        .insert({
          commemorative_date_id: input.dateId,
          product_id: input.productId,
          ...(input.variantId ? { variant_id: input.variantId } : {}),
          reason,
          excluded_by: input.userId,
        })
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new CurationWriteDeniedError();
    },
    onSuccess: () => {
      refresh();
      toast.success('Produto excluído desta data');
    },
    onError,
  });

  const removeExclusion = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('commemorative_date_exclusions')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new CurationWriteDeniedError();
    },
    onSuccess: () => {
      refresh();
      toast.success('Exclusão removida');
    },
    onError,
  });

  return { saveColor, removeColor, addExclusion, removeExclusion };
}
