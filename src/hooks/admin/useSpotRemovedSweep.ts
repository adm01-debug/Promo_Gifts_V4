/**
 * useSpotRemovedSweep — varredura "Removidos da SPOT" (fn_mark_removed_from_spot) em
 * /admin/descontinuados. As RPCs admin (migration 20261209060001) exigem admin ou superior:
 *   - fn_admin_spot_removed_sweep(p_dry_run, p_window_hours): simula (padrão) ou aplica
 *   - fn_admin_spot_removed_list(p_limit): variantes já marcadas como removidas
 *   - fn_admin_spot_removed_revert(p_source_ids): desfaz a marca de itens marcados por engano
 * A varredura ABORTA (sem alterar nada) com lista vazia ou cobertura < 80% das variantes ativas.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export interface SpotSweepResult {
  aborted: boolean;
  reason: 'cobertura_insuficiente' | 'fornecedor_nao_encontrado' | 'lista_vazia' | null;
  dry_run: boolean;
  known_active: number;
  seen: number;
  coverage: number;
  min_coverage?: number;
  to_remove: number;
  to_restore: number;
  sample_remove?: string[];
  applied_remove: number;
  applied_restore: number;
  window_hours: number;
  last_synced_at: string | null;
}

export interface SpotRemovedItem {
  id: string;
  supplier_sku: string | null;
  removed_at: string | null;
  last_synced_at: string | null;
  variant_sku: string | null;
  product_id: string | null;
  product_name: string | null;
}

export interface SpotRemovedList {
  total: number;
  items: SpotRemovedItem[];
}

/** Texto para o gestor quando a varredura aborta (nada foi alterado). */
export function sweepAbortMessage(
  result: Pick<SpotSweepResult, 'coverage' | 'known_active' | 'reason' | 'seen'>,
): string {
  switch (result.reason) {
    case 'lista_vazia':
      return 'Nenhum SKU da SPOT foi visto na janela escolhida: a sincronização do estoque está parada. Nada foi alterado.';
    case 'cobertura_insuficiente':
      return `Só ${result.seen.toLocaleString('pt-BR')} de ${result.known_active.toLocaleString('pt-BR')} variantes ativas foram vistas na janela (${Math.round(result.coverage * 100)}%). Isso indica sincronização incompleta, não produto descontinuado. Nada foi alterado.`;
    case 'fornecedor_nao_encontrado':
      return 'Fornecedor SPOT/Stricker não encontrado no cadastro. Nada foi alterado.';
    default:
      return 'Varredura abortada. Nada foi alterado.';
  }
}

const LIST_KEY = ['spot-removed-list'] as const;

function isSpotSweepResult(v: unknown): v is SpotSweepResult {
  return (
    !!v &&
    typeof v === 'object' &&
    'aborted' in v &&
    typeof v.aborted === 'boolean' &&
    'dry_run' in v &&
    typeof v.dry_run === 'boolean'
  );
}

export function useSpotRemovedList() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async (): Promise<SpotRemovedList> => {
      const { data, error } = await untypedRpc('fn_admin_spot_removed_list', { p_limit: 200 });
      if (error) throw new Error(error.message);
      const payload: { total?: number; items?: SpotRemovedItem[] } =
        data && typeof data === 'object' ? data : {};
      return {
        total: typeof payload.total === 'number' ? payload.total : 0,
        items: Array.isArray(payload.items) ? payload.items : [],
      };
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function useSpotRemovedSweep() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      dryRun: boolean;
      windowHours?: number;
    }): Promise<SpotSweepResult> => {
      const { data, error } = await untypedRpc('fn_admin_spot_removed_sweep', {
        p_dry_run: vars.dryRun,
        p_window_hours: vars.windowHours ?? 72,
      });
      if (error) throw new Error(error.message);
      if (!isSpotSweepResult(data)) throw new Error('Resposta inesperada da varredura da SPOT.');
      return data;
    },
    onSuccess: (result) => {
      if (!result.dry_run) {
        void qc.invalidateQueries({ queryKey: LIST_KEY });
      }
    },
  });
}

export function useSpotRemovedRevert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sourceIds: string[]): Promise<number> => {
      const { data, error } = await untypedRpc('fn_admin_spot_removed_revert', {
        p_source_ids: sourceIds,
      });
      if (error) throw new Error(error.message);
      return Number(data ?? 0);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
}
