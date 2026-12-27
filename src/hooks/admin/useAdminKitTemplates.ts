/**
 * Admin Kit Templates Hook
 * CRUD para a tabela kit_templates (admin only).
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { sanitizeError } from '@/lib/security/sanitize-error';
import type { TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import type { KitTemplateRow } from '@/hooks/kit-builder/useKitTemplates';
import {
  fetchKitTemplateOrder,
  saveKitTemplateOrder,
  sortByTemplateOrder,
} from '@/lib/kit-builder/template-showcase';

const QUERY_KEY = ['admin-kit-templates'] as const;
const ORDER_KEY = ['admin-kit-templates-order'] as const;

export type KitTemplateInput = Partial<Omit<KitTemplateRow, 'created_at' | 'id' | 'updated_at'>> & {
  name: string;
};

export function useAdminKitTemplates() {
  const queryClient = useQueryClient();

  const { data: templates = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('kit_templates')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as KitTemplateRow[];
    },
    staleTime: 30_000,
  });

  const upsertMutation = useMutation({
    mutationFn: async ({ id, ...payload }: KitTemplateInput & { id?: string }) => {
      if (id) {
        const { error } = await supabase
          .from('kit_templates')
          .update(payload as unknown as TablesUpdate<'kit_templates'>)
          .eq('id', id);
        if (error) throw error;
        return id;
      }
      const { data, error } = await supabase
        .from('kit_templates')
        .insert(payload as unknown as TablesInsert<'kit_templates'>)
        .select('id')
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['kit-templates'] });
      toast.success('Template salvo');
    },
    onError: (err: Error) => toast.error('Operação falhou', { description: sanitizeError(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('kit_templates')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('Sem permissão para excluir (apenas dev)');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['kit-templates'] });
      toast.success('Template removido');
    },
    onError: (err: Error) => toast.error('Erro ao remover', { description: sanitizeError(err) }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .from('kit_templates')
        .update({ is_active: isActive })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['kit-templates'] });
    },
  });

  const orderQuery = useQuery({
    queryKey: ORDER_KEY,
    queryFn: fetchKitTemplateOrder,
    staleTime: 30_000,
  });

  const orderMutation = useMutation({
    mutationFn: ({ ids, userId }: { ids: string[]; userId: string }) =>
      saveKitTemplateOrder(ids, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ORDER_KEY });
      queryClient.invalidateQueries({ queryKey: ['kit-templates'] });
    },
    onError: (err: Error) =>
      toast.error('Não foi possível salvar a ordem', { description: sanitizeError(err) }),
  });

  return {
    templates: sortByTemplateOrder(templates, orderQuery.data ?? []),
    /** Sem a ordem lida não dá para reordenar sem apagar a que existe. */
    canReorder: orderQuery.isSuccess && !orderMutation.isPending,
    saveOrder: orderMutation.mutate,
    isLoading,
    upsert: upsertMutation.mutateAsync,
    isUpserting: upsertMutation.isPending,
    remove: deleteMutation.mutateAsync,
    isRemoving: deleteMutation.isPending,
    toggleActive: toggleActiveMutation.mutateAsync,
  };
}
