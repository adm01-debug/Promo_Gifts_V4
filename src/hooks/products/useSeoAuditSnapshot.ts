/**
 * useSeoAuditSnapshot — leitura de `public.product_seo`.
 *
 * A nota de SEO de cada produto era calculada, gravada e nunca mostrada a
 * ninguém. O painel que a mostra foi escrito contra `public.seo_audit_log`,
 * que não existe mais nesse schema: a tabela virou `archive.seo_audit_log`
 * (93.884 registros, última rodada em 16/07/2026) e o PostgREST só expõe
 * `public` — então o painel só sabia mostrar erro.
 *
 * A fonte viva é a satélite `public.product_seo`: uma linha por produto
 * (`UNIQUE (product_id)`), com `seo_score`, `seo_issues` e
 * `seo_last_audit_at`, legível por `authenticated`.
 *
 * Por ser retrato do estado atual, e não log de rodada, o hook lê a tabela
 * inteira em vez de recortar o dia da última rodada: recortar escondia 914
 * dos 928 produtos críticos, cuja auditoria é mais antiga ou nunca houve.
 *
 * Os três contadores por faixa de nota são feitos no banco (`head: true`), e
 * não sobre a lista carregada, para continuarem certos quando a lista é
 * truncada.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

export const SEO_AUDIT_QUERY_KEY = 'seo-audit-snapshot';
export const SEO_AUDIT_LIMIT = 400;

const COLUMNS = 'product_id,seo_score,seo_issues,seo_last_audit_at,meta_title,products(slug)';

/** Linha crua de `product_seo`, com o `slug` embutido de `products`. */
interface LinhaSatelite {
  product_id: string;
  seo_score: number | null;
  seo_issues: unknown;
  seo_last_audit_at: string | null;
  meta_title: string | null;
  /** Embed do PostgREST: objeto, lista ou nulo conforme a cardinalidade. */
  products: unknown;
}

export interface SeoAuditRow {
  entity_id: string;
  entity_type: string | null;
  seo_score: number | null;
  /** A satélite guarda só a nota atual: sempre nulo desde a troca de fonte. */
  previous_score: number | null;
  /** jsonb: lista de problemas em texto já pronto para o usuário. */
  issues: unknown;
  /** jsonb: traz `slug` e `meta_title` do produto na hora da auditoria. */
  meta_snapshot: unknown;
  audited_at: string | null;
  /** Idem `previous_score`: a satélite não registra o gatilho da rodada. */
  audit_trigger: string | null;
}

export interface SeoAuditData {
  rows: SeoAuditRow[];
  /** Produtos com registro de SEO no catálogo. */
  total: number;
  criticos: number;
  aMelhorar: number;
  bons: number;
  /** Auditoria mais recente registrada na satélite. */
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

/** O embed do PostgREST vem como objeto ou lista, conforme a cardinalidade. */
function slugDe(valor: unknown): string | null {
  const item: unknown = Array.isArray(valor) ? valor[0] : valor;
  if (typeof item !== 'object' || item === null || !('slug' in item)) return null;
  return typeof item.slug === 'string' ? item.slug : null;
}

/**
 * Valida a forma da linha vinda do PostgREST antes de usar. Sem isso o
 * resultado do `select` só entrava por asserção de tipo, que mente em runtime
 * quando a coluna falta.
 */
function lerLinhaSatelite(valor: unknown): LinhaSatelite | null {
  if (typeof valor !== 'object' || valor === null) return null;
  if (!('product_id' in valor && typeof valor.product_id === 'string')) return null;
  if (!('seo_score' in valor && 'seo_issues' in valor)) return null;
  if (!('seo_last_audit_at' in valor && 'meta_title' in valor && 'products' in valor)) return null;
  return {
    product_id: valor.product_id,
    seo_score: typeof valor.seo_score === 'number' ? valor.seo_score : null,
    seo_issues: valor.seo_issues,
    seo_last_audit_at: typeof valor.seo_last_audit_at === 'string' ? valor.seo_last_audit_at : null,
    meta_title: typeof valor.meta_title === 'string' ? valor.meta_title : null,
    products: valor.products,
  };
}

/** Satélite → forma que o painel já lê, sem mexer no componente. */
export function paraLinhaDeAuditoria(linha: LinhaSatelite): SeoAuditRow {
  return {
    entity_id: linha.product_id,
    entity_type: 'product',
    seo_score: linha.seo_score,
    previous_score: null,
    issues: linha.seo_issues,
    meta_snapshot: { meta_title: linha.meta_title, slug: slugDe(linha.products) },
    audited_at: linha.seo_last_audit_at,
    audit_trigger: null,
  };
}

export function useSeoAuditSnapshot(limit = SEO_AUDIT_LIMIT): UseSeoAuditSnapshotResult {
  const { data, isLoading, isError, error, refetch } = useQuery<SeoAuditData>({
    queryKey: [SEO_AUDIT_QUERY_KEY, limit],
    queryFn: async () => {
      const ultima = await supabase
        .from('product_seo')
        .select('seo_last_audit_at')
        .order('seo_last_audit_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();

      if (ultima.error) throw new Error(ultima.error.message);

      const rodadaEm = ultima.data?.seo_last_audit_at ?? null;

      const naFaixa = async (minimo: number | null, maximo: number | null) => {
        let consulta = supabase
          .from('product_seo')
          .select('product_id', { count: 'exact', head: true });

        if (minimo !== null) consulta = consulta.gte('seo_score', minimo);
        if (maximo !== null) consulta = consulta.lt('seo_score', maximo);

        const { count, error: faixaError } = await consulta;
        if (faixaError) throw new Error(faixaError.message);
        return count ?? 0;
      };

      const [rowsResponse, criticos, aMelhorar, bons] = await Promise.all([
        // COLUMNS e uma string montada em tempo de execucao: o compilador tenta resolver o
        // tipo dela e estoura (TS2589). As colunas existem em product_seo.
        supabase
          .from('product_seo')
          .select(COLUMNS as never, { count: 'exact' })
          // Nota mais baixa primeiro: a lista é a fila de trabalho, não um relatório.
          .order('seo_score', { ascending: true, nullsFirst: false })
          .limit(limit),
        naFaixa(null, 50),
        naFaixa(50, 80),
        naFaixa(80, null),
      ]);

      if (rowsResponse.error) throw new Error(rowsResponse.error.message);

      const dados: unknown[] = rowsResponse.data ?? [];
      const rows: SeoAuditRow[] = dados
        .map(lerLinhaSatelite)
        .filter((linha): linha is LinhaSatelite => linha !== null)
        .map(paraLinhaDeAuditoria);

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
