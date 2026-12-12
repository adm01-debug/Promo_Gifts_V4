/**
 * Definições de atributos técnicos (public.attribute_definitions).
 * Leitura: usuário da organização. Escrita: RLS is_org_owner_or_admin(organization_id).
 * Nunca há DELETE: a definição é desativada (is_active=false). O slug é a chave gravada em
 * product_attributes.attribute_key, por isso não é editado depois de criado.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { ORGANIZATION_ID } from '@/components/admin/products/new-supplier/types';
import { describeWriteError } from '@/components/admin/attributes-manager/attributeUtils';

export type AttributeDefinition = Tables<'attribute_definitions'>;

export const ATTRIBUTE_DEFINITIONS_QK = ['admin', 'attribute_definitions'] as const;

export async function fetchAttributeDefinitions(): Promise<AttributeDefinition[]> {
  const { data, error } = await supabase
    .from('attribute_definitions')
    .select('*')
    .order('display_order', { ascending: true })
    .order('display_name', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** Quantos produtos ativos usam este atributo (product_attributes.attribute_key = slug). */
export async function countProductsUsingAttribute(slug: string): Promise<number> {
  const { count, error } = await supabase
    .from('product_attributes')
    .select('id', { count: 'exact', head: true })
    .eq('attribute_key', slug)
    .eq('is_active', true);
  if (error) throw error;
  return count ?? 0;
}

export function useAttributeDefinitions() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ATTRIBUTE_DEFINITIONS_QK,
    queryFn: fetchAttributeDefinitions,
    staleTime: 60_000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ATTRIBUTE_DEFINITIONS_QK }).catch(() => undefined);
  };
  const onError = (e: unknown) => toast.error(describeWriteError(e));

  const createDefinition = useMutation({
    mutationFn: async (
      payload: Omit<TablesInsert<'attribute_definitions'>, 'organization_id'>,
    ): Promise<void> => {
      const { error } = await supabase
        .from('attribute_definitions')
        .insert({ ...payload, organization_id: ORGANIZATION_ID });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Atributo criado');
    },
    onError,
  });

  const updateDefinition = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: TablesUpdate<'attribute_definitions'>;
    }): Promise<void> => {
      const { error } = await supabase.from('attribute_definitions').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Atributo atualizado');
    },
    onError,
  });

  return {
    definitions: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    createDefinition,
    updateDefinition,
  };
}
