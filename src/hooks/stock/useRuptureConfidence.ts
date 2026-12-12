/**
 * useRuptureConfidence — leitura de `vw_rupture_confidence_audit` e
 * `vw_rupture_live_divergence`.
 *
 * As duas views dizem o quanto o alerta de ruptura de estoque é confiável e
 * onde a classificação mudou entre o último retrato e o estoque de agora.
 * Nenhuma das duas tinha consumidor no `src/`: o sistema media a própria
 * confiança e guardava a resposta para si.
 *
 * As duas são pequenas (31 e 17 linhas hoje), então são carregadas inteiras —
 * não há truncagem nem contagem separada para fazer.
 *
 * Detalhe da forma dos dados: cada linha de `vw_rupture_confidence_audit` é um
 * grupo (fornecedor × nível de alerta × nível de confiança) e `total_vss` é a
 * contagem desse grupo. As colunas `insuficiente/baixa/media/alta` repetem a
 * mesma contagem na coluna que corresponde ao `confidence_level` da linha, ou
 * seja são redundantes; o hook usa `confidence_level` + `total_vss`.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const RUPTURE_CONFIDENCE_QUERY_KEY = 'rupture-confidence-audit';

const CONFIDENCE_COLUMNS =
  'supplier_name,nivel_alerta,confidence_level,total_vss,pct_confianca_alta_media';
const DIVERGENCE_COLUMNS =
  'vss_id,supplier_name,supplier_sku,nivel_snapshot,nivel_live,stock_snapshot,stock_live,delta_stock,abs_delta,ema_diaria,lead_time_efetivo,cobertura_live,score_composto,status_drift,last_synced_at';

export interface RuptureConfidenceRow {
  supplier_name: string | null;
  /** 'OK' | 'ATENÇÃO' | 'ALERTA' | 'CRÍTICO' | 'RUPTURA'. */
  nivel_alerta: string | null;
  /** 'ALTA' | 'MÉDIA' | 'BAIXA' | 'INSUFICIENTE'. */
  confidence_level: string | null;
  total_vss: number | string | null;
  pct_confianca_alta_media: number | string | null;
}

export interface RuptureDivergenceRow {
  vss_id: string;
  supplier_name: string | null;
  supplier_sku: string | null;
  nivel_snapshot: string | null;
  nivel_live: string | null;
  stock_snapshot: number | null;
  stock_live: number | null;
  delta_stock: number | null;
  abs_delta: number | null;
  ema_diaria: number | string | null;
  lead_time_efetivo: number | null;
  cobertura_live: number | string | null;
  score_composto: number | string | null;
  /** 'DEGRADOU' | 'DEGRADOU_CRÍTICO' | 'MELHOROU' … */
  status_drift: string | null;
  last_synced_at: string | null;
}

export interface RuptureConfidenceData {
  confianca: RuptureConfidenceRow[];
  divergencias: RuptureDivergenceRow[];
}

export interface UseRuptureConfidenceResult extends RuptureConfidenceData {
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

const VAZIO: RuptureConfidenceData = { confianca: [], divergencias: [] };

export function useRuptureConfidence(): UseRuptureConfidenceResult {
  const { data, isLoading, isError, error, refetch } = useQuery<RuptureConfidenceData>({
    queryKey: [RUPTURE_CONFIDENCE_QUERY_KEY],
    queryFn: async () => {
      const [confiancaResponse, divergenciaResponse] = await Promise.all([
        supabase
          .from('vw_rupture_confidence_audit')
          .select(CONFIDENCE_COLUMNS)
          .order('total_vss', { ascending: false, nullsFirst: false }),
        supabase
          .from('vw_rupture_live_divergence')
          .select(DIVERGENCE_COLUMNS)
          // Score composto alto primeiro: é a fila de risco, não um relatório.
          .order('score_composto', { ascending: false, nullsFirst: false }),
      ]);

      if (confiancaResponse.error) throw new Error(confiancaResponse.error.message);
      if (divergenciaResponse.error) throw new Error(divergenciaResponse.error.message);

      return {
        confianca: confiancaResponse.data ?? [],
        divergencias: (divergenciaResponse.data ?? []).flatMap((row) =>
          // vss_id é a chave da linha; a view o tipa como nulável, linha sem ele não é exibível.
          row.vss_id ? [{ ...row, vss_id: row.vss_id }] : [],
        ),
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    ...(data ?? VAZIO),
    isLoading,
    isError,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}
