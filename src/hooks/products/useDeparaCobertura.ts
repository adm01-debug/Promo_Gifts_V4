import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

/**
 * Painel "Cobertura do de-para" da tela Categoria a revisar (etapa 5d da padronização de categorias).
 *
 * RPCs da migration 20261208233000 (só admin, SECURITY INVOKER):
 * - `fn_depara_cobertura(p_dias)`: por fornecedor, produtos criados no período em subcategoria final,
 *   categoria-mãe e sem categoria; ativos em categoria-mãe; códigos das cargas do período sem destino.
 * - `fn_depara_codigos_sem_mapeamento(p_dias, p_fornecedor)`: a lista desses códigos com o número de
 *   produtos de cada um.
 */

export const DEPARA_PERIODOS = [7, 30, 90] as const;

export interface DeparaCoberturaRow {
  supplierId: string;
  supplierName: string;
  novos: number;
  novosFinal: number;
  novosMae: number;
  novosSem: number;
  ativosMae: number;
  codigosSemMapeamento: number;
  produtosComCodigoSemMapeamento: number;
}

export type MotivoSemMapeamento = 'sem_cadastro' | 'sem_destino';

export interface CodigoSemMapeamento {
  codigo: string;
  nome: string | null;
  motivo: MotivoSemMapeamento;
  produtos: number;
}

interface CoberturaRpcRow {
  fornecedor_id: string;
  fornecedor: string | null;
  novos: number | string | null;
  novos_subcategoria_final: number | string | null;
  novos_categoria_mae: number | string | null;
  novos_sem_categoria: number | string | null;
  ativos_categoria_mae: number | string | null;
  codigos_sem_mapeamento: number | string | null;
  produtos_com_codigo_sem_mapeamento: number | string | null;
}

interface CodigoRpcRow {
  codigo: string;
  nome_codigo: string | null;
  motivo: MotivoSemMapeamento;
  produtos: number | string | null;
}

export const DEPARA_COBERTURA_KEYS = {
  all: ['depara-cobertura'] as const,
  resumo: (dias: number) => ['depara-cobertura', 'resumo', dias] as const,
  codigos: (dias: number, supplierId: string) =>
    ['depara-cobertura', 'codigos', dias, supplierId] as const,
};

/** % dos produtos novos que chegaram em subcategoria final; null sem produto novo no período. */
export function percentFinal(row: Pick<DeparaCoberturaRow, 'novos' | 'novosFinal'>): number | null {
  if (row.novos <= 0) return null;
  return Math.round((row.novosFinal / row.novos) * 100);
}

const n = (v: number | string | null | undefined) => Number(v ?? 0);

export function useDeparaCobertura(dias: number) {
  return useQuery({
    queryKey: DEPARA_COBERTURA_KEYS.resumo(dias),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<DeparaCoberturaRow[]> => {
      const { data, error } = await untypedRpc('fn_depara_cobertura', { p_dias: dias });
      if (error) throw error;
      const rows: CoberturaRpcRow[] = data ?? [];
      return rows.map((r) => ({
        supplierId: r.fornecedor_id,
        supplierName: r.fornecedor ?? '—',
        novos: n(r.novos),
        novosFinal: n(r.novos_subcategoria_final),
        novosMae: n(r.novos_categoria_mae),
        novosSem: n(r.novos_sem_categoria),
        ativosMae: n(r.ativos_categoria_mae),
        codigosSemMapeamento: n(r.codigos_sem_mapeamento),
        produtosComCodigoSemMapeamento: n(r.produtos_com_codigo_sem_mapeamento),
      }));
    },
  });
}

/** Só busca quando a lista do fornecedor é aberta. */
export function useCodigosSemMapeamento(dias: number, supplierId: string, enabled: boolean) {
  return useQuery({
    queryKey: DEPARA_COBERTURA_KEYS.codigos(dias, supplierId),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<CodigoSemMapeamento[]> => {
      const { data, error } = await untypedRpc('fn_depara_codigos_sem_mapeamento', {
        p_dias: dias,
        p_fornecedor: supplierId,
      });
      if (error) throw error;
      const rows: CodigoRpcRow[] = data ?? [];
      return rows.map((r) => ({
        codigo: r.codigo,
        nome: r.nome_codigo,
        motivo: r.motivo,
        produtos: n(r.produtos),
      }));
    },
  });
}
