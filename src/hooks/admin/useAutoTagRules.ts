import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { AutoTagRuleRow } from '@/components/admin/auto-tag-rules/autoTagRuleModel';

/**
 * Regras de tag automática (`public.auto_tag_rules`). RLS existente: SELECT para authenticated;
 * INSERT/UPDATE só `is_admin_or_above`; DELETE só dev, por isso a tela desativa em vez de apagar.
 */
export const AUTO_TAG_RULES_KEY = ['admin-auto-tag-rules'] as const;
export const AUTO_TAG_RULES_TAGS_KEY = ['admin-auto-tag-rules-tags'] as const;

const RULE_COLUMNS =
  'id, rule_name, rule_type, condition_field, condition_operator, condition_value, condition_value_max, tag_slug, priority, is_active';

export interface RulePayload {
  rule_name: string;
  rule_type: string;
  condition_field: string;
  condition_operator: string;
  condition_value: string;
  condition_value_max: string | null;
  tag_slug: string;
  priority: number;
  is_active: boolean;
}

export function useAutoTagRules() {
  return useQuery({
    queryKey: AUTO_TAG_RULES_KEY,
    staleTime: 60_000,
    queryFn: async (): Promise<AutoTagRuleRow[]> => {
      const { data, error } = await supabase
        .from('auto_tag_rules')
        .select(RULE_COLUMNS)
        .order('priority', { ascending: true })
        .order('rule_name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface TagOption {
  slug: string;
  name: string;
}

/** Tags ativas que o motor consegue aplicar (ele só grava tag com `is_active = true`). */
export function useActiveTagOptions() {
  return useQuery({
    queryKey: AUTO_TAG_RULES_TAGS_KEY,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TagOption[]> => {
      const { data, error } = await supabase
        .from('tags')
        .select('slug, name')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSaveAutoTagRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id?: string; payload: RulePayload }) => {
      const query = vars.id
        ? supabase.from('auto_tag_rules').update(vars.payload).eq('id', vars.id)
        : supabase.from('auto_tag_rules').insert(vars.payload);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.id ? 'Regra atualizada.' : 'Regra criada.');
      void queryClient.invalidateQueries({ queryKey: AUTO_TAG_RULES_KEY });
    },
    onError: (error: Error) => {
      toast.error('Não foi possível salvar a regra.', { description: sanitizeError(error) });
    },
  });
}

export function useToggleAutoTagRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from('auto_tag_rules')
        .update({ is_active: vars.isActive })
        .eq('id', vars.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: AUTO_TAG_RULES_KEY });
    },
    onError: (error: Error) => {
      toast.error('Não foi possível alterar a regra.', { description: sanitizeError(error) });
    },
  });
}
