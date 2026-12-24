/**
 * useCategoryMarketingLinks — padrões de marketing por categoria.
 *
 *   datasComemorativas → category_commemorative_dates (commemorative_date_id)
 *   publicoAlvo        → category_target_audiences    (target_audience_id)
 *
 * Cada vínculo diz "produtos desta categoria costumam servir para esta data/este público"
 * (relevance_score, is_primary). A aba Marketing do produto lê estes vínculos como sugestão
 * (ver `categoryMarketingSuggestions.ts`). Aqui a edição, só para owner/admin.
 *
 * Permissão (RLS): leitura authenticated; INSERT/UPDATE `is_admin_or_above`; DELETE só dev, então
 * "remover" é `is_active = false`. UPDATE negado pela RLS afeta 0 linhas sem erro: toda escrita pede
 * `.select('id')` e 0 linhas vira `CategoryConfigDeniedError`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { isRlsDenialError } from '@/lib/security/rls-denial-logger';
import { CategoryConfigDeniedError } from './useCategoryCopywriting';

export type CategoryMarketingKind = 'datasComemorativas' | 'publicoAlvo';

export const RELEVANCE_MIN = 1;
export const RELEVANCE_MAX = 10;
export const RELEVANCE_DEFAULT = 5;

export interface CategoryMarketingLink {
  id: string;
  optionId: string;
  name: string;
  isPrimary: boolean;
  relevanceScore: number;
  isActive: boolean;
}

export interface CategoryMarketingOption {
  id: string;
  name: string;
}

/** relevance_score vai de 1 a 10 (CHECK em category_target_audiences). */
export function clampRelevance(value: number): number {
  if (!Number.isFinite(value)) return RELEVANCE_DEFAULT;
  return Math.min(Math.max(Math.round(value), RELEVANCE_MIN), RELEVANCE_MAX);
}

/** Mais relevante primeiro; principal desempata; depois ordem alfabética. */
export function sortMarketingLinks<T extends Pick<CategoryMarketingLink, 'isPrimary' | 'name' | 'relevanceScore'>>(
  links: readonly T[],
): T[] {
  return [...links].sort(
    (a, b) =>
      b.relevanceScore - a.relevanceScore ||
      Number(b.isPrimary) - Number(a.isPrimary) ||
      a.name.localeCompare(b.name, 'pt-BR'),
  );
}

function toError(error: PostgrestError): Error {
  if (isRlsDenialError(error)) return new CategoryConfigDeniedError();
  if (error.code === '23505') return new Error('Este item já está vinculado à categoria.');
  return new Error(error.message);
}

export async function fetchCategoryMarketingLinks(
  kind: CategoryMarketingKind,
  categoryId: string,
): Promise<CategoryMarketingLink[]> {
  if (kind === 'datasComemorativas') {
    const { data, error } = await supabase
      .from('category_commemorative_dates')
      .select(
        'id, commemorative_date_id, is_primary, relevance_score, is_active, commemorative_dates(name)',
      )
      .eq('category_id', categoryId);
    if (error) throw toError(error);
    return sortMarketingLinks(
      (data ?? []).map((r) => ({
        id: r.id,
        optionId: r.commemorative_date_id,
        name: r.commemorative_dates?.name ?? '(sem nome)',
        isPrimary: r.is_primary ?? false,
        relevanceScore: r.relevance_score ?? RELEVANCE_DEFAULT,
        isActive: r.is_active,
      })),
    );
  }
  const { data, error } = await supabase
    .from('category_target_audiences')
    .select('id, target_audience_id, is_primary, relevance_score, is_active, target_audiences(name)')
    .eq('category_id', categoryId);
  if (error) throw toError(error);
  return sortMarketingLinks(
    (data ?? []).map((r) => ({
      id: r.id,
      optionId: r.target_audience_id,
      name: r.target_audiences?.name ?? '(sem nome)',
      isPrimary: r.is_primary ?? false,
      relevanceScore: r.relevance_score ?? RELEVANCE_DEFAULT,
      isActive: r.is_active,
    })),
  );
}

export async function fetchMarketingOptions(
  kind: CategoryMarketingKind,
): Promise<CategoryMarketingOption[]> {
  const query =
    kind === 'datasComemorativas'
      ? supabase.from('commemorative_dates').select('id, name').eq('is_active', true)
      : supabase.from('target_audiences').select('id, name').eq('is_active', true);
  const { data, error } = await query.order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((o) => ({ id: o.id, name: o.name }));
}

export interface LinkPatch {
  isPrimary?: boolean;
  relevanceScore?: number;
  isActive?: boolean;
}

function patchToColumns(patch: LinkPatch) {
  return {
    ...(patch.isPrimary !== undefined && { is_primary: patch.isPrimary }),
    ...(patch.relevanceScore !== undefined && {
      relevance_score: clampRelevance(patch.relevanceScore),
    }),
    ...(patch.isActive !== undefined && { is_active: patch.isActive }),
  };
}

function ensureAffected(rows: unknown[] | null): void {
  if (!rows || rows.length === 0) throw new CategoryConfigDeniedError();
}

export async function addCategoryMarketingLink(
  kind: CategoryMarketingKind,
  categoryId: string,
  optionId: string,
): Promise<void> {
  const { data, error } =
    kind === 'datasComemorativas'
      ? await supabase
          .from('category_commemorative_dates')
          .insert({ category_id: categoryId, commemorative_date_id: optionId })
          .select('id')
      : await supabase
          .from('category_target_audiences')
          .insert({ category_id: categoryId, target_audience_id: optionId })
          .select('id');
  if (error) throw toError(error);
  ensureAffected(data);
}

export async function updateCategoryMarketingLink(
  kind: CategoryMarketingKind,
  linkId: string,
  patch: LinkPatch,
): Promise<void> {
  const columns = patchToColumns(patch);
  const { data, error } =
    kind === 'datasComemorativas'
      ? await supabase
          .from('category_commemorative_dates')
          .update(columns)
          .eq('id', linkId)
          .select('id')
      : await supabase.from('category_target_audiences').update(columns).eq('id', linkId).select('id');
  if (error) throw toError(error);
  ensureAffected(data);
}

const KEYS = {
  links: (kind: CategoryMarketingKind, categoryId: string) =>
    ['category-marketing', 'links', kind, categoryId] as const,
  options: (kind: CategoryMarketingKind) => ['category-marketing', 'options', kind] as const,
};

export function useCategoryMarketingLinks(kind: CategoryMarketingKind, categoryId: string | null) {
  return useQuery({
    queryKey: KEYS.links(kind, categoryId ?? ''),
    enabled: !!categoryId,
    staleTime: 60_000,
    retry: 1,
    queryFn: () => fetchCategoryMarketingLinks(kind, categoryId ?? ''),
  });
}

export function useMarketingOptions(kind: CategoryMarketingKind) {
  return useQuery({
    queryKey: KEYS.options(kind),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => fetchMarketingOptions(kind),
  });
}

export function useCategoryMarketingMutations(
  kind: CategoryMarketingKind,
  categoryId: string | null,
) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['category-marketing', 'links', kind] });
  const add = useMutation({
    mutationFn: (optionId: string) => {
      if (!categoryId) throw new Error('Categoria não informada.');
      return addCategoryMarketingLink(kind, categoryId, optionId);
    },
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: (args: { linkId: string; patch: LinkPatch }) =>
      updateCategoryMarketingLink(kind, args.linkId, args.patch),
    onSuccess: invalidate,
  });
  return { add, update };
}
