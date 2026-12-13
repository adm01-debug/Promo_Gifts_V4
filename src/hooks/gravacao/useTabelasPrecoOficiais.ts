/**
 * useTabelasPrecoOficiais — tabelas de preço de gravação oficiais, para leitura.
 *
 * Único consumidor de `public.v_tabela_preco_gravacao_oficial_public` no `src/`.
 * A view expõe só as tabelas com `ativo = true` (a política RLS de SELECT da
 * base `tabela_preco_gravacao_oficial` é exatamente `ativo = true`, para `anon`
 * e `authenticated`), então o painel fala sempre das tabelas em vigor.
 *
 * `select` nunca usa `*`: a coluna `opcoes_modificadores` é um jsonb grande
 * (histórico de fixes, multiplicadores, materiais) e não entra nesta tela.
 *
 * `useGravacaoV2.ts` lê a mesma base para PRECIFICAR; aqui é só auditoria de
 * cadastro, por isso hook e query key separados.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const TABELAS_GRAVACAO_QUERY_KEY = 'tabelas-preco-gravacao-oficiais';
export const TABELAS_GRAVACAO_LIMIT = 300;

const COLUMNS = [
  'id',
  'codigo',
  'codigo_curto',
  'nome',
  'grupo_tecnica',
  'ativo',
  'max_cores',
  'max_pontos',
  'cobra_por_cor',
  'cobra_por_area',
  'cobra_por_pontos',
  'cobra_aplicacao',
  'custo_setup_por_cor',
  'usa_faixa_dimensional',
  'preco_minimo_unitario',
  'preco_maximo_unitario',
  'area_maxima_cm2',
  'area_maxima_texto',
  'validade_inicio',
  'validade_fim',
  'ordem_exibicao',
].join(',');

/** Uma tabela oficial. PostgREST serializa `numeric` como string. */
export interface TabelaPrecoOficialRow {
  id: string;
  codigo: string | null;
  codigo_curto: string | null;
  nome: string | null;
  grupo_tecnica: string | null;
  ativo: boolean | null;
  max_cores: number | null;
  max_pontos: number | null;
  cobra_por_cor: boolean | null;
  cobra_por_area: boolean | null;
  cobra_por_pontos: boolean | null;
  cobra_aplicacao: boolean | null;
  custo_setup_por_cor: boolean | null;
  usa_faixa_dimensional: boolean | null;
  preco_minimo_unitario: number | string | null;
  preco_maximo_unitario: number | string | null;
  area_maxima_cm2: number | string | null;
  area_maxima_texto: string | null;
  validade_inicio: string | null;
  validade_fim: string | null;
  ordem_exibicao: number | null;
}

export interface UseTabelasPrecoOficiaisResult {
  rows: TabelaPrecoOficialRow[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  /** true quando o limite cortou a lista. */
  truncada: boolean;
}

export function useTabelasPrecoOficiais(
  limit = TABELAS_GRAVACAO_LIMIT,
): UseTabelasPrecoOficiaisResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [TABELAS_GRAVACAO_QUERY_KEY, limit],
    queryFn: async () => {
      const { data: rowsData, error: queryError } = await supabase
        .from('v_tabela_preco_gravacao_oficial_public')
        .select(COLUMNS)
        .order('grupo_tecnica', { ascending: true, nullsFirst: false })
        .order('ordem_exibicao', { ascending: true, nullsFirst: false })
        .limit(limit)
        .returns<TabelaPrecoOficialRow[]>();

      if (queryError) throw new Error(queryError.message);
      // O gerador marca toda coluna de view como anulavel; `.returns<T>()`
      // fixa o contrato da view uma vez, sem asserção no ponto de uso.
      const rows = rowsData ?? [];
      return rows;
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const rows = data ?? [];

  return {
    rows,
    isLoading,
    error: error instanceof Error ? error : null,
    refetch: () => {
      refetch();
    },
    truncada: rows.length >= limit,
  };
}
