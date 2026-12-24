/**
 * useEngravingAuditLog — leitura de `public.audit_log_gravacao`.
 *
 * A tabela guarda 1.064 alterações feitas nas tabelas oficiais de preço de
 * gravação (`tabela_preco_gravacao_oficial` e `..._faixa`) desde abril/2026 e
 * não tinha nenhum consumidor no `src/`: ninguém no admin conseguia ver quando
 * um preço de gravação mudou.
 *
 * Dois cuidados que a forma dos dados obriga:
 *
 * 1. `valor_antes` e `valor_depois` são snapshots completos da linha
 *    (~2,4 KB por registro, ~2,6 MB no total). A lista NÃO os carrega; eles
 *    são buscados sob demanda, um registro por vez, em `useEngravingAuditEntry`.
 * 2. `campos_alterados` está NULL nos 1.064 registros — o trigger nunca
 *    preencheu a coluna. Então o "o que mudou" é calculado comparando os dois
 *    snapshots no cliente (`diffSnapshots`), não lido dessa coluna.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

/** jsonb chega como `Json`: o guard troca o cast por checagem na borda. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const ENGRAVING_AUDIT_QUERY_KEY = 'engraving-audit-log';
export const ENGRAVING_AUDIT_ENTRY_QUERY_KEY = 'engraving-audit-entry';
export const ENGRAVING_AUDIT_LIMIT = 400;

/** Colunas leves: sem os snapshots, que são carregados sob demanda. */
const LIST_COLUMNS = 'id,tabela_origem,operacao,registro_id,codigo_tabela,usuario,ts';

export interface EngravingAuditRow {
  id: number;
  /** 'tabela_preco_gravacao_oficial' ou 'tabela_preco_gravacao_oficial_faixa'. */
  tabela_origem: string;
  /** 'INSERT' | 'UPDATE' | 'DELETE'. */
  operacao: string;
  registro_id: string;
  codigo_tabela: string | null;
  usuario: string | null;
  ts: string | null;
}

export interface EngravingAuditData {
  rows: EngravingAuditRow[];
  total: number;
  inserts: number;
  updates: number;
  deletes: number;
  /** Registros sem `campos_alterados` preenchido pelo trigger. */
  semCamposAlterados: number;
}

export interface UseEngravingAuditLogResult extends EngravingAuditData {
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

const VAZIO: EngravingAuditData = {
  rows: [],
  total: 0,
  inserts: 0,
  updates: 0,
  deletes: 0,
  semCamposAlterados: 0,
};

async function contar(operacao: string): Promise<number> {
  const { count, error } = await supabase
    .from('audit_log_gravacao')
    .select('id', { count: 'exact', head: true })
    .eq('operacao', operacao);

  if (error) throw new Error(error.message);
  return count ?? 0;
}

export function useEngravingAuditLog(limit = ENGRAVING_AUDIT_LIMIT): UseEngravingAuditLogResult {
  const { data, isLoading, isError, error, refetch } = useQuery<EngravingAuditData>({
    queryKey: [ENGRAVING_AUDIT_QUERY_KEY, limit],
    queryFn: async () => {
      const [rowsResponse, insertsCount, updatesCount, deletesCount, semCamposResponse] =
        await Promise.all([
          supabase
            .from('audit_log_gravacao')
            .select(LIST_COLUMNS, { count: 'exact' })
            .order('ts', { ascending: false, nullsFirst: false })
            .limit(limit),
          contar('INSERT'),
          contar('UPDATE'),
          contar('DELETE'),
          supabase
            .from('audit_log_gravacao')
            .select('id', { count: 'exact', head: true })
            .is('campos_alterados', null),
        ]);

      if (rowsResponse.error) throw new Error(rowsResponse.error.message);
      if (semCamposResponse.error) throw new Error(semCamposResponse.error.message);

      const rows: EngravingAuditRow[] = rowsResponse.data ?? [];

      return {
        rows,
        // `count` e não `rows.length`: o total segue certo quando a lista bate
        // o limite de carga.
        total: rowsResponse.count ?? rows.length,
        inserts: insertsCount,
        updates: updatesCount,
        deletes: deletesCount,
        semCamposAlterados: semCamposResponse.count ?? 0,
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

export interface EngravingAuditSnapshots {
  valor_antes: Record<string, unknown> | null;
  valor_depois: Record<string, unknown> | null;
}

export interface UseEngravingAuditEntryResult {
  snapshots: EngravingAuditSnapshots | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
}

/**
 * Busca os dois snapshots de UM registro. Fica desabilitado enquanto nenhuma
 * linha está aberta, para não puxar os ~2,6 MB da tabela inteira.
 */
export function useEngravingAuditEntry(id: number | null): UseEngravingAuditEntryResult {
  const { data, isLoading, isError, error } = useQuery<EngravingAuditSnapshots>({
    queryKey: [ENGRAVING_AUDIT_ENTRY_QUERY_KEY, id],
    enabled: id !== null,
    queryFn: async () => {
      const { data: row, error: queryError } = await supabase
        .from('audit_log_gravacao')
        .select('valor_antes,valor_depois')
        .eq('id', id!)
        .maybeSingle();

      if (queryError) throw new Error(queryError.message);

      const antes: unknown = row?.valor_antes ?? null;
      const depois: unknown = row?.valor_depois ?? null;
      return {
        valor_antes: isRecord(antes) ? antes : null,
        valor_depois: isRecord(depois) ? depois : null,
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    snapshots: data ?? null,
    isLoading,
    isError,
    error: error ?? null,
  };
}
