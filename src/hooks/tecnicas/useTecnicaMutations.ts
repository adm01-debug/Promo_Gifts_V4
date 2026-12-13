/**
 * Hook: Mutations de T?cnicas
 *
 * Respons?vel por: CRUD operations (create, update, delete, toggle)
 *
 * FIX (cat?logo anexo A, item L37): as mutations gravavam em
 * `personalization_techniques`, mas a listagem (`useTecnicasList`) e a
 * precifica??o leem `tabela_preco_gravacao_oficial` (bridge `tecnica_gravacao`).
 * Resultado: o admin salvava a edi??o numa tabela que o cat?logo nunca l? e o
 * valor antigo continuava valendo no or?amento. Agora toda escrita vai para a
 * tabela de pre?o, com as colunas traduzidas por `toTecnicaPriceTablePatch`.
 */
import { dbInvokeSingle } from '@/lib/db/postgrest';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TECNICAS_QUERY_KEYS } from '@/hooks/tecnicas/keys';
import type { PersonalizationTechniqueRaw } from '@/types/tecnica-unificada';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import {
  toTecnicaPriceTablePatch,
  TECNICA_FIELD_NOT_PERSISTED_MESSAGE,
} from '@/lib/tecnicas/tecnica-price-table-patch';

/**
 * Tabela que a listagem e a precifica??o realmente consomem.
 * Escrita pelo alias do bridge: `tabela_preco_gravacao_oficial`.
 */
const TECNICA_WRITE_TABLE = 'tecnica_gravacao';

function warnUnsupported(unsupported: string[]): void {
  if (unsupported.length === 0) return;
  toast.warning(TECNICA_FIELD_NOT_PERSISTED_MESSAGE);
}

/**
 * Todas as mutations para t?cnicas em um ?nico hook
 */
export function useTecnicaMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: TECNICAS_QUERY_KEYS.all });
  };

  // Toggle status
  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      await dbInvokeSingle({
        table: TECNICA_WRITE_TABLE,
        operation: 'update',
        id,
        data: toTecnicaPriceTablePatch({ is_active: ativo }).data,
      });
    },
    onSuccess: (_, { ativo }) => {
      invalidate();
      toast.success(ativo ? 'T?cnica ativada!' : 'T?cnica desativada!');
    },
    onError: () => {
      toast.error('Erro ao alterar status da t?cnica');
    },
  });

  // Create
  const createMutation = useMutation({
    mutationFn: async (data: Partial<PersonalizationTechniqueRaw>) => {
      const patch = toTecnicaPriceTablePatch(
        data as Record<string, unknown>,
      );
      warnUnsupported(patch.unsupported);
      const codigo = String(patch.data.codigo ?? '').trim();
      if (!codigo) {
        throw new Error('C?digo da t?cnica ? obrigat?rio.');
      }
      await dbInvokeSingle({
        table: TECNICA_WRITE_TABLE,
        operation: 'insert',
        data: {
          ...patch.data,
          // codigo_tabela ? NOT NULL na tabela de pre?o.
          codigo_tabela: codigo,
          nome: patch.data.nome ?? codigo,
        },
      });
    },
    onSuccess: () => {
      invalidate();
      toast.success('T?cnica criada!');
    },
    onError: (error: Error) => {
      logger.error('[useTecnicaMutations] falha ao criar técnica', error);
      toast.error('Erro ao criar técnica');
    },
  });

  // Update
  const updateMutation = useMutation({
    mutationFn: async ({ id, ...data }: Partial<PersonalizationTechniqueRaw> & { id: string }) => {
      const patch = toTecnicaPriceTablePatch(data as Record<string, unknown>);
      warnUnsupported(patch.unsupported);
      if (Object.keys(patch.data).length === 0) return;
      await dbInvokeSingle({
        table: TECNICA_WRITE_TABLE,
        operation: 'update',
        id,
        data: patch.data,
      });
    },
    onSuccess: () => {
      invalidate();
      toast.success('T?cnica atualizada!');
    },
    onError: () => {
      toast.error('Erro ao atualizar t?cnica');
    },
  });

  // Delete
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await dbInvokeSingle({
        table: TECNICA_WRITE_TABLE,
        operation: 'delete',
        id,
      });
    },
    onSuccess: () => {
      invalidate();
      toast.success('T?cnica removida!');
    },
    onError: () => {
      toast.error('Erro ao remover t?cnica');
    },
  });

  return {
    // Toggle
    toggleStatus: toggleStatusMutation.mutate,
    toggleStatusAsync: toggleStatusMutation.mutateAsync,
    isToggling: toggleStatusMutation.isPending,
    // Create
    create: createMutation.mutate,
    createAsync: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    // Update
    update: updateMutation.mutate,
    updateAsync: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    // Delete
    remove: deleteMutation.mutate,
    removeAsync: deleteMutation.mutateAsync,
    isRemoving: deleteMutation.isPending,
    // Combined loading state
    isMutating:
      toggleStatusMutation.isPending ||
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
  };
}