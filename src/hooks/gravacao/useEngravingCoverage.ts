/**
 * useEngravingCoverage — cobertura de gravação do catálogo.
 *
 * Lê três views de auditoria que o banco já agrega e que nenhum arquivo do
 * front consultava:
 *
 *   v_gravacao_cobertura        92 linhas · uma por tabela de preço de gravação
 *   v_audit_cobertura_tecnicas  17 linhas · uma por grupo de técnica
 *   v_audit_paradoxos_gravacao  4.390 linhas · um defeito de configuração por linha
 *
 * As duas primeiras são pequenas e vêm inteiras. A de paradoxos é limitada a
 * PARADOXOS_LIMIT linhas com `count: 'exact'`, para o total ser contado no
 * banco e continuar correto quando a lista é truncada.
 *
 * PostgREST não tem GROUP BY: o agrupamento por código de paradoxo é feito no
 * componente, sobre as linhas carregadas, e o total vem do count exato.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const ENGRAVING_COVERAGE_QUERY_KEY = 'engraving-coverage';
export const PARADOXOS_LIMIT = 500;

const COBERTURA_COLUMNS =
  'grupo_tecnica,codigo_tabela,tecnica_nome,tecnica_ativa,produtos_configurados,total_areas_configuradas,min_largura_cm,max_largura_cm,avg_largura_cm,pct_produtos_ativos';

const GRUPOS_COLUMNS =
  'grupo,grupo_nome,catalogo_ativo,tabelas_ativas,tabelas_inativas,legacy,revivable,archive,status';

const PARADOXOS_COLUMNS =
  'codigo_paradoxo,descricao,codigo_tabela,nome,grupo_tecnica,produto_sku,location_code,detalhe,severidade';

/** `numeric` do PostgREST chega como string ou número; normalize antes de usar. */
export type Numerico = number | string | null;

export interface CoberturaRow {
  grupo_tecnica: string | null;
  codigo_tabela: string | null;
  tecnica_nome: string | null;
  tecnica_ativa: boolean | null;
  produtos_configurados: number | null;
  total_areas_configuradas: number | null;
  min_largura_cm: Numerico;
  max_largura_cm: Numerico;
  avg_largura_cm: Numerico;
  pct_produtos_ativos: Numerico;
}

export interface GrupoRow {
  grupo: string | null;
  grupo_nome: string | null;
  catalogo_ativo: number | null;
  tabelas_ativas: number | null;
  tabelas_inativas: number | null;
  legacy: number | null;
  revivable: number | null;
  archive: number | null;
  status: string | null;
}

export interface ParadoxoRow {
  codigo_paradoxo: string | null;
  descricao: string | null;
  codigo_tabela: string | null;
  nome: string | null;
  grupo_tecnica: string | null;
  produto_sku: string | null;
  location_code: string | null;
  detalhe: string | null;
  severidade: string | null;
}

export interface EngravingCoverageData {
  cobertura: CoberturaRow[];
  grupos: GrupoRow[];
  paradoxos: ParadoxoRow[];
  /** Total de paradoxos contado no banco, não o tamanho da lista carregada. */
  totalParadoxos: number;
  truncado: boolean;
}

export interface UseEngravingCoverageResult {
  data: EngravingCoverageData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useEngravingCoverage(): UseEngravingCoverageResult {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [ENGRAVING_COVERAGE_QUERY_KEY],
    queryFn: async (): Promise<EngravingCoverageData> => {
      const [cobertura, grupos, paradoxos] = await Promise.all([
        supabase
          .from('v_gravacao_cobertura')
          .select(COBERTURA_COLUMNS)
          .order('produtos_configurados', { ascending: false, nullsFirst: false }),
        supabase.from('v_audit_cobertura_tecnicas').select(GRUPOS_COLUMNS).order('grupo'),
        supabase
          .from('v_audit_paradoxos_gravacao')
          .select(PARADOXOS_COLUMNS, { count: 'exact' })
          .order('severidade')
          .order('produto_sku')
          .limit(PARADOXOS_LIMIT),
      ]);

      if (cobertura.error) throw new Error(cobertura.error.message);
      if (grupos.error) throw new Error(grupos.error.message);
      if (paradoxos.error) throw new Error(paradoxos.error.message);

      const linhasParadoxo: ParadoxoRow[] = paradoxos.data ?? [];
      const total = paradoxos.count ?? linhasParadoxo.length;

      const coberturaRows: CoberturaRow[] = cobertura.data ?? [];
      const gruposRows: GrupoRow[] = grupos.data ?? [];
      return {
        cobertura: coberturaRows,
        grupos: gruposRows,
        paradoxos: linhasParadoxo,
        totalParadoxos: total,
        truncado: total > linhasParadoxo.length,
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
