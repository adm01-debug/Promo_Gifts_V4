/**
 * Sugestões de marketing herdadas da categoria do produto (aba Marketing do produto).
 *
 * Lê os padrões por categoria (`category_commemorative_dates`, `category_target_audiences`) e propõe
 * as datas/os públicos que o produto ainda não tem. Só sugere: grava apenas quando a pessoa clica em
 * "Aplicar sugestões da categoria", pelo mesmo fluxo de escrita da aba (`selectMarketingOption`,
 * vínculo `manual`, que a pessoa pode remover depois).
 */
import { supabase } from '@/integrations/supabase/client';
import {
  selectMarketingOption,
  type MarketingCategoryKey,
  type MarketingLink,
} from './productMarketingData';

export interface CategorySuggestion {
  optionId: string;
  name: string;
  isPrimary: boolean;
  relevanceScore: number;
}

export interface CategoryMarketingSuggestions {
  categoryId: string | null;
  publicoAlvo: CategorySuggestion[];
  datasComemorativas: CategorySuggestion[];
}

export type SuggestionKey = Extract<MarketingCategoryKey, 'datasComemorativas' | 'publicoAlvo'>;
export const SUGGESTION_KEYS: readonly SuggestionKey[] = ['publicoAlvo', 'datasComemorativas'];

const RELEVANCE_DEFAULT = 5;

function sortSuggestions(list: CategorySuggestion[]): CategorySuggestion[] {
  return [...list].sort(
    (a, b) =>
      b.relevanceScore - a.relevanceScore ||
      Number(b.isPrimary) - Number(a.isPrimary) ||
      a.name.localeCompare(b.name, 'pt-BR'),
  );
}

export async function fetchCategoryMarketingSuggestions(
  productId: string,
): Promise<CategoryMarketingSuggestions> {
  const { data: product, error: productError } = await supabase
    .from('products')
    .select('category_id')
    .eq('id', productId)
    .maybeSingle();
  if (productError) throw new Error(productError.message);
  const categoryId = product?.category_id ?? null;
  if (!categoryId) return { categoryId: null, publicoAlvo: [], datasComemorativas: [] };

  const [dates, audiences] = await Promise.all([
    supabase
      .from('category_commemorative_dates')
      .select('commemorative_date_id, is_primary, relevance_score, commemorative_dates(name)')
      .eq('category_id', categoryId)
      .eq('is_active', true)
      .order('relevance_score', { ascending: false }),
    supabase
      .from('category_target_audiences')
      .select('target_audience_id, is_primary, relevance_score, target_audiences(name)')
      .eq('category_id', categoryId)
      .eq('is_active', true)
      .order('relevance_score', { ascending: false }),
  ]);
  if (dates.error) throw new Error(dates.error.message);
  if (audiences.error) throw new Error(audiences.error.message);

  return {
    categoryId,
    datasComemorativas: sortSuggestions(
      (dates.data ?? []).map((r) => ({
        optionId: r.commemorative_date_id,
        name: r.commemorative_dates?.name ?? '(sem nome)',
        isPrimary: r.is_primary ?? false,
        relevanceScore: r.relevance_score ?? RELEVANCE_DEFAULT,
      })),
    ),
    publicoAlvo: sortSuggestions(
      (audiences.data ?? []).map((r) => ({
        optionId: r.target_audience_id,
        name: r.target_audiences?.name ?? '(sem nome)',
        isPrimary: r.is_primary ?? false,
        relevanceScore: r.relevance_score ?? RELEVANCE_DEFAULT,
      })),
    ),
  };
}

/** Sugestões que o produto ainda não tem ativas (vínculo desligado conta como ausente). */
export function pendingSuggestions(
  suggestions: readonly CategorySuggestion[],
  links: readonly MarketingLink[],
): CategorySuggestion[] {
  const active = new Set(links.filter((l) => l.isActive).map((l) => l.optionId));
  return suggestions.filter((s) => !active.has(s.optionId));
}

export interface ApplyResult {
  applied: number;
  failed: number;
  firstError: unknown;
}

/** Marca cada sugestão pendente (religa vínculo desligado ou cria um manual). Segue após falha. */
export async function applyCategorySuggestions(
  productId: string,
  pending: Record<SuggestionKey, readonly CategorySuggestion[]>,
  links: Record<SuggestionKey, readonly MarketingLink[]>,
): Promise<ApplyResult> {
  let applied = 0;
  let failed = 0;
  let firstError: unknown = null;
  for (const key of SUGGESTION_KEYS) {
    for (const suggestion of pending[key]) {
      const existing = links[key].find((l) => l.optionId === suggestion.optionId);
      try {
        await selectMarketingOption(productId, key, suggestion.optionId, existing);
        applied += 1;
      } catch (err) {
        failed += 1;
        firstError ??= err;
      }
    }
  }
  return { applied, failed, firstError };
}
