/**
 * Grupos de atributos técnicos (public.attribute_groups).
 * Leitura: usuário da organização. Escrita: RLS is_org_owner_or_admin(organization_id).
 * Nunca há DELETE: o grupo é desativado (is_active=false).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { ORGANIZATION_ID } from '@/components/admin/products/new-supplier/types';
import { describeWriteError } from '@/components/admin/attributes-manager/attributeUtils';

export type AttributeGroup = Tables<'attribute_groups'>;

export const ATTRIBUTE_GROUPS_QK = ['admin', 'attribute_groups'] as const;

export async function fetchAttributeGroups(): Promise<AttributeGroup[]> {
  const { data, error } = await supabase
    .from('attribute_groups')
    .select('*')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export function useAttributeGroups() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ATTRIBUTE_GROUPS_QK,
    queryFn: fetchAttributeGroups,
    staleTime: 60_000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ATTRIBUTE_GROUPS_QK }).catch(() => undefined);
  };
  const onError = (e: unknown) => toast.error(describeWriteError(e));

  const createGroup = useMutation({
    mutationFn: async (
      payload: Omit<TablesInsert<'attribute_groups'>, 'organization_id'>,
    ): Promise<void> => {
      const { error } = await supabase
        .from('attribute_groups')
        .insert({ ...payload, organization_id: ORGANIZATION_ID });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Grupo criado');
    },
    onError,
  });

  const updateGroup = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: TablesUpdate<'attribute_groups'>;
    }): Promise<void> => {
      const { error } = await supabase.from('attribute_groups').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Grupo atualizado');
    },
    onError,
  });

  const reorderGroups = useMutation({
    mutationFn: async (pairs: Array<{ id: string; display_order: number }>): Promise<void> => {
      for (const { id, display_order } of pairs) {
        const { error } = await supabase
          .from('attribute_groups')
          .update({ display_order })
          .eq('id', id);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
    onError,
  });

  return {
    groups: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    createGroup,
    updateGroup,
    reorderGroups,
  };
}
