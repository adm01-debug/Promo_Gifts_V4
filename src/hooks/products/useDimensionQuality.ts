/**
 * useDimensionQuality — qualidade de dimensões e peso do catálogo.
 *
 * Lê duas views de auditoria que o banco já agrega e que nenhum arquivo do
 * front consultava:
 *
 *   v_products_dimensions_audit      8.481 linhas · uma por produto, com status_qualidade
 *   v_dimensions_source_divergence      22 linhas · medidas fisicamente impossíveis
 *
 * Por que importa: frete é calculado por dimensão e peso. Produto sem medida,
 * ou com medida absurda, erra o frete em cada pedido.
 *
 * As 8.481 linhas não vêm inteiras. Os totais usam `count: 'exact', head: true`
 * — contados no banco, portanto corretos mesmo quando a lista é truncada — e a
 * lista traz só o que exige ação: produtos ATIVOS em CRITICO ou VAZIO.
 * A view de divergência é pequena e vem inteira.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const DIMENSION_QUALITY_QUERY_KEY = 'dimension-quality';
export const DIMENSION_QUALITY_LIMIT = 300;

const AUDIT_COLUMNS =
  'product_id,sku,name,supplier_name,is_active,dimensions_source,length_cm,width_cm,height_cm,weight_g,sem_dimensoes,dimensoes_completas,sem_fonte,status_qualidade';

const DIVERGENCE_COLUMNS =
  'id,sku,supplier_name,dimensions_source,scalar_length_cm,scalar_width_cm,scalar_height_cm,weight_g,jsonb_length_cm,jsonb_width_cm,jsonb_height_cm,length_diff_cm,width_diff_cm,height_diff_cm,severity';

/** `numeric` do PostgREST chega como string ou número. */
export type Numerico = number | string | null;

export interface DimensionAuditRow {
  product_id: string;
  sku: string | null;
  name: string | null;
  supplier_name: string | null;
  is_active: boolean | null;
  dimensions_source: string | null;
  length_cm: Numerico;
  width_cm: Numerico;
  height_cm: Numerico;
  weight_g: number | null;
  sem_dimensoes: boolean | null;
  dimensoes_completas: boolean | null;
  sem_fonte: boolean | null;
  status_qualidade: string | null;
}

export interface DimensionDivergenceRow {
  id: string;
  sku: string | null;
  supplier_name: string | null;
  dimensions_source: string | null;
  scalar_length_cm: Numerico;
  scalar_width_cm: Numerico;
  scalar_height_cm: Numerico;
  weight_g: number | null;
  jsonb_length_cm: Numerico;
  jsonb_width_cm: Numerico;
  jsonb_height_cm: Numerico;
  length_diff_cm: Numerico;
  width_diff_cm: Numerico;
  height_diff_cm: Numerico;
  severity: string | null;
}

export interface DimensionQualityData {
  /** Produtos ativos em CRITICO ou VAZIO — o que exige ação. */
  acaoNecessaria: DimensionAuditRow[];
  /** Total dos que exigem ação, contado no banco. */
  totalAcaoNecessaria: number;
  truncado: boolean;
  divergencias: DimensionDivergenceRow[];
  /** Contagens do banco, por status, só de produtos ativos. */
  ativosPorStatus: Record<string, number>;
  ativosSemDimensoes: number;
  ativosSemPeso: number;
  ativosSemFonte: number;
}

export interface UseDimensionQualityResult {
  data: DimensionQualityData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

export const STATUS_AUDITADOS = ['COMPLETO', 'PARCIAL', 'VAZIO', 'CRITICO'] as const;

/** Contagem no banco, só de produtos ativos: nenhuma linha é trazida. */
async function contarStatus(status: string): Promise<number> {
  const { count, error } = await supabase
    .from('v_products_dimensions_audit')
    .select('product_id', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq('status_qualidade', status);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function contarFlagAtiva(coluna: 'sem_dimensoes' | 'sem_fonte'): Promise<number> {
  const { count, error } = await supabase
    .from('v_products_dimensions_audit')
    .select('product_id', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq(coluna, true);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function contarSemPeso(): Promise<number> {
  const { count, error } = await supabase
    .from('v_products_dimensions_audit')
    .select('product_id', { count: 'exact', head: true })
    .eq('is_active', true)
    .is('weight_g', null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export function useDimensionQuality(): UseDimensionQualityResult {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [DIMENSION_QUALITY_QUERY_KEY],
    queryFn: async (): Promise<DimensionQualityData> => {
      // Tupla fixa e o grupo por status em Promise.all separados (ainda em
      // paralelo): o spread `...porStatus` apagava a inferencia de tupla e
      // obrigava a castar cada contagem para `number`.
      const [[lista, divergencias, semDimensoes, semPeso, semFonte], porStatus] = await Promise.all(
        [
          Promise.all([
            supabase
              .from('v_products_dimensions_audit')
              .select(AUDIT_COLUMNS, { count: 'exact' })
              .eq('is_active', true)
              .in('status_qualidade', ['CRITICO', 'VAZIO'])
              .order('status_qualidade')
              .order('sku')
              .limit(DIMENSION_QUALITY_LIMIT),
            supabase
              .from('v_dimensions_source_divergence')
              .select(DIVERGENCE_COLUMNS)
              .order('severity'),
            contarFlagAtiva('sem_dimensoes'),
            contarSemPeso(),
            contarFlagAtiva('sem_fonte'),
          ]),
          Promise.all(STATUS_AUDITADOS.map((s) => contarStatus(s))),
        ],
      );

      if (lista.error) throw new Error(lista.error.message);
      if (divergencias.error) throw new Error(divergencias.error.message);

      const linhasBrutas: DimensionAuditRow[] = lista.data ?? [];
      const linhas = linhasBrutas.filter(
        (r) => typeof r.product_id === 'string' && r.product_id.length > 0,
      );
      const total = lista.count ?? linhas.length;
      const divergenciasBrutas: DimensionDivergenceRow[] = divergencias.data ?? [];
      const divergenciasReais = divergenciasBrutas.filter(
        (d) => typeof d.id === 'string' && d.id.length > 0,
      );

      const ativosPorStatus: Record<string, number> = {};
      STATUS_AUDITADOS.forEach((s, i) => {
        ativosPorStatus[s] = porStatus[i];
      });

      return {
        acaoNecessaria: linhas,
        totalAcaoNecessaria: total,
        truncado: total > linhas.length,
        divergencias: divergenciasReais,
        ativosPorStatus,
        ativosSemDimensoes: semDimensoes,
        ativosSemPeso: semPeso,
        ativosSemFonte: semFonte,
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    data,
    isLoading,
    isError,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
  };
}
