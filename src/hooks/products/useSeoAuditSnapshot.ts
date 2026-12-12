/**
 * useSeoAuditSnapshot — leitura de `public.seo_audit_log`.
 *
 * A tabela tem 93.884 registros de auditoria de SEO do catálogo e não tinha
 * nenhum consumidor no `src/`: a nota de SEO de cada produto era calculada,
 * gravada e nunca mostrada a ninguém.
 *
 * A auditoria roda em lote (`audit_trigger = 'scheduled'`), um registro por
 * produto por rodada. Então o hook primeiro descobre a data da rodada mais
 * recente e depois lê apenas ela — é o retrato atual do catálogo, sem precisar
 * de `distinct on`, que o PostgREST não oferece.
 *
 * Os três contadores por faixa de nota são feitos no banco (`head: true`), e
 * não sobre a lista carregada, para continuarem certos quando a lista é
 * truncada.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const SEO_AUDIT_QUERY_KEY = 'seo-audit-snapshot';
export const SEO_AUDIT_LIMIT = 400;

const COLUMNS =
  'entity_id,entity_type,seo_score,previous_score,issues,meta_snapshot,audited_at,audit_trigger';

export interface SeoAuditRow {
  entity_id: string;
  entity_type: string | null;
  seo_score: number | null;
  previous_score: number | null;
  /** jsonb: lista de problemas em texto já pronto para o usuário. */
  issues: unknown;
  /** jsonb: traz `slug` e `meta_title` do produto na hora da auditoria. */
  meta_snapshot: unknown;
  audited_at: string | null;
  audit_trigger: string | null;
}

export interface SeoAuditData {
  rows: SeoAuditRow[];
  /** Produtos auditados na rodada mais recente. */
  total: number;
  criticos: number;
  aMelhorar: number;
  bons: number;
  /** Quando a última rodada aconteceu. */
  rodadaEm: string | null;
}

export interface UseSeoAuditSnapshotResult extends SeoAuditData {
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

const VAZIO: SeoAuditData = {
  rows: [],
  total: 0,
  criticos: 0,
  aMelhorar: 0,
  bons: 0,
  rodadaEm: null,
};

/** Primeiro instante do dia da rodada, no formato que o PostgREST aceita. */
export function diaDaAuditoria(ts: string): string {
  return ts.slice(0, 10);
}

export function useSeoAuditSnapshot(limit = SEO_AUDIT_LIMIT): UseSeoAuditSnapshotResult {
  const { data, isLoading, isError, error, refetch } = useQuery<SeoAuditData>({
    queryKey: [SEO_AUDIT_QUERY_KEY, limit],
    queryFn: async () => {
      const ultima = await supabase
        .from('seo_audit_log')
        .select('audited_at')
        .order('audited_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();

      if (ultima.error) throw new Error(ultima.error.message);

      const rodadaEm = ultima.data?.audited_at ?? null;
      if (!rodadaEm) return VAZIO;

      const desde = diaDaAuditoria(rodadaEm);

      const naFaixa = async (minimo: number | null, maximo: number | null) => {
        let consulta = supabase
          .from('seo_audit_log')
          .select('entity_id', { count: 'exact', head: true })
          .gte('audited_at', desde);

        if (minimo !== null) consulta = consulta.gte('seo_score', minimo);
        if (maximo !== null) consulta = consulta.lt('seo_score', maximo);

        const { count, error: faixaError } = await consulta;
        if (faixaError) throw new Error(faixaError.message);
        return count ?? 0;
      };

      const [rowsResponse, criticos, aMelhorar, bons] = await Promise.all([
        supabase
          .from('seo_audit_log')
          .select(COLUMNS, { count: 'exact' })
          .gte('audited_at', desde)
          // Nota mais baixa primeiro: a lista é a fila de trabalho, não um relatório.
          .order('seo_score', { ascending: true, nullsFirst: false })
          .limit(limit),
        naFaixa(null, 50),
        naFaixa(50, 80),
        naFaixa(80, null),
      ]);

      if (rowsResponse.error) throw new Error(rowsResponse.error.message);

      const rows = (rowsResponse.data ?? []) as SeoAuditRow[];

      return {
        rows,
        total: rowsResponse.count ?? rows.length,
        criticos,
        aMelhorar,
        bons,
        rodadaEm,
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
