/**
 * useCategoryVariationTypes — quais tipos de variação (cor, tamanho, capacidade...) valem por categoria
 * (`category_variation_types`): se é obrigatório, se vale também para as subcategorias e a ordem.
 *
 * A tabela tem ~20 linhas, então uma única leitura traz todas e a herança é resolvida em memória
 * (`resolveEffectiveVariationTypes`), subindo pela categoria pai.
 *
 * Herança: um vínculo (categoria A, tipo T) com `inherit_from_parent = true` vale também para toda
 * subcategoria de A que não tenha o próprio vínculo com T.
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

export interface VariationTypeLink {
  id: string;
  categoryId: string;
  variationTypeId: string;
  name: string;
  isRequired: boolean;
  inheritFromParent: boolean;
  displayOrder: number;
  isActive: boolean;
}

export interface VariationTypeOption {
  id: string;
  name: string;
}

export interface EffectiveVariationType {
  link: VariationTypeLink;
  /** id da categoria ancestral de onde o vínculo vem; null = vínculo da própria categoria. */
  inheritedFromCategoryId: string | null;
}

const MAX_DEPTH = 10;

/**
 * Tipos de variação que valem para a categoria: os próprios (ativos) e os herdados dos ancestrais.
 * Ordenados por `displayOrder` e, em empate, por nome.
 */
export function resolveEffectiveVariationTypes(
  categoryId: string,
  parentOf: ReadonlyMap<string, string | null>,
  links: readonly VariationTypeLink[],
): EffectiveVariationType[] {
  const result = new Map<string, EffectiveVariationType>();
  let current: string | null | undefined = categoryId;
  const seen = new Set<string>();
  let depth = 0;
  while (current && !seen.has(current) && depth < MAX_DEPTH) {
    seen.add(current);
    const isSelf = current === categoryId;
    for (const link of links) {
      if (link.categoryId !== current || !link.isActive) continue;
      if (!isSelf && !link.inheritFromParent) continue;
      if (result.has(link.variationTypeId)) continue; // o vínculo mais próximo vence
      result.set(link.variationTypeId, {
        link,
        inheritedFromCategoryId: isSelf ? null : current,
      });
    }
    current = parentOf.get(current);
    depth += 1;
  }
  return [...result.values()].sort(
    (a, b) =>
      a.link.displayOrder - b.link.displayOrder || a.link.name.localeCompare(b.link.name, 'pt-BR'),
  );
}

export interface VariationLinkPatch {
  isRequired?: boolean;
  inheritFromParent?: boolean;
  displayOrder?: number;
  isActive?: boolean;
}

function toError(error: PostgrestError): Error {
  if (isRlsDenialError(error)) return new CategoryConfigDeniedError();
  if (error.code === '23505') return new Error('Este tipo já está vinculado à categoria.');
  return new Error(error.message);
}

function ensureAffected(rows: unknown[] | null): void {
  if (!rows || rows.length === 0) throw new CategoryConfigDeniedError();
}

const KEYS = {
  links: ['category-variation-types', 'links'] as const,
  types: ['category-variation-types', 'types'] as const,
};

export function useAllCategoryVariationLinks() {
  return useQuery({
    queryKey: KEYS.links,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<VariationTypeLink[]> => {
      const { data, error } = await supabase
        .from('category_variation_types')
        .select(
          'id, category_id, variation_type_id, is_required, inherit_from_parent, display_order, is_active, variation_types(name)',
        );
      if (error) throw toError(error);
      return (data ?? []).map((r) => ({
        id: r.id,
        categoryId: r.category_id,
        variationTypeId: r.variation_type_id,
        name: r.variation_types?.name ?? '(sem nome)',
        isRequired: r.is_required ?? false,
        inheritFromParent: r.inherit_from_parent ?? true,
        displayOrder: r.display_order ?? 0,
        isActive: r.is_active ?? true,
      }));
    },
  });
}

export function useVariationTypeOptions() {
  return useQuery({
    queryKey: KEYS.types,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<VariationTypeOption[]> => {
      const { data, error } = await supabase
        .from('variation_types')
        .select('id, name')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map((t) => ({ id: t.id, name: t.name }));
    },
  });
}

export function useCategoryVariationMutations(categoryId: string | null) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: KEYS.links });

  const add = useMutation({
    mutationFn: async (variationTypeId: string): Promise<void> => {
      if (!categoryId) throw new Error('Categoria não informada.');
      const { data, error } = await supabase
        .from('category_variation_types')
        .insert({ category_id: categoryId, variation_type_id: variationTypeId })
        .select('id');
      if (error) throw toError(error);
      ensureAffected(data);
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async (args: { linkId: string; patch: VariationLinkPatch }): Promise<void> => {
      const { patch } = args;
      const columns = {
        ...(patch.isRequired !== undefined && { is_required: patch.isRequired }),
        ...(patch.inheritFromParent !== undefined && {
          inherit_from_parent: patch.inheritFromParent,
        }),
        ...(patch.displayOrder !== undefined && { display_order: patch.displayOrder }),
        ...(patch.isActive !== undefined && { is_active: patch.isActive }),
      };
      const { data, error } = await supabase
        .from('category_variation_types')
        .update(columns)
        .eq('id', args.linkId)
        .select('id');
      if (error) throw toError(error);
      ensureAffected(data);
    },
    onSuccess: invalidate,
  });

  return { add, update };
}
