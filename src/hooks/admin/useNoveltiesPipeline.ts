/**
 * Esteira de novidades (`public.product_novelties`): gestão e curadoria.
 *
 * Medido no banco: 2.338 registros, 267 vigentes, **0 destaques vigentes** (os
 * 4 únicos `is_highlighted` estão todos inativos) e 25 vencendo em 7 dias.
 * Nenhum arquivo de `src/` lia `product_novelties`, `vw_product_novelties_active`
 * ou `vw_novelty_health`, e nada ligava `is_highlighted` — por isso a faixa de
 * destaques da home (`vw_novelties_home_highlights`) é permanentemente vazia.
 *
 * Bloqueios que obrigam a passar por RPC `SECURITY DEFINER`
 * (`supabase/migrations/20261206190000_fn_novidades_pipeline.sql`):
 * - a policy de SELECT da tabela é `USING (is_active = true)`, então as 2.071
 *   linhas inativas (o histórico) são invisíveis a uma tela de gestão;
 * - há GRANT UPDATE para `authenticated` mas NENHUMA policy de UPDATE: um
 *   update direto do front gravaria 0 linhas sem erro;
 * - `authenticated` não tem SELECT em `vw_novelty_health`;
 * - `get_novelties_stats()` é SECURITY INVOKER e devolve o total filtrado pela
 *   RLS (267 em vez de 2.338).
 *
 * Escrita: só `fn_novelty_set_flags`. Desligar `is_active` tira o produto da
 * vitrine /novidades na hora, porque o gatilho `trg_pn_sync_products` espelha
 * o campo em `products.is_new`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RlsDeniedError, sanitizeError } from '@/lib/security/sanitize-error';
import { untypedRpc } from '@/lib/supabase-untyped';

export const NOVELTIES_PAGE_SIZE = 50;

export type NoveltyStatusFilter = 'destaques' | 'expirando' | 'inativas' | 'todas' | 'vigentes';

export interface NoveltyRow {
  noveltyId: string;
  productId: string | null;
  productName: string;
  productSku: string;
  supplierCode: string | null;
  supplierProductCode: string | null;
  source: string;
  detectedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  isActive: boolean;
  isHighlighted: boolean;
  notes: string | null;
  primaryImageUrl: string | null;
  salePrice: number;
  stockQuantity: number;
  totalCount: number;
}

export interface NoveltyStats {
  total: number;
  vigentes: number;
  destaquesVigentes: number;
  destaquesQualquer: number;
  expirando7d: number;
  inativas: number;
  semImagem: number;
  semPreco: number;
}

export interface NoveltySourceRow {
  source: string;
  total: number;
  vigentes: number;
  ultimaDeteccao: string | null;
  diasSemNovidade: number | null;
}

export interface NoveltyHealth {
  frontendBadgeCount: number;
  dbPipelineCount: number;
  diff: number;
  totalRaw: number;
  stockout: number;
  priceZero: number;
  noImage: number;
  anonTruncate: number;
  authTruncate: number;
  checkedAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Linhas de RPC sem asserção de tipo (baseline `as <Tipo>`: tipar retorno de RPC). */
function rpcRows(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data) ? data.filter(isRecord) : [];
}

function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

function nullableNum(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function str(value: unknown, fallback = '--'): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

function nullableStr(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function mapNoveltyRow(row: Record<string, unknown>): NoveltyRow {
  return {
    noveltyId: String(row.novelty_id ?? ''),
    productId: nullableStr(row.product_id),
    productName: str(row.product_name, 'Sem nome'),
    productSku: str(row.product_sku, 'sem SKU'),
    supplierCode: nullableStr(row.supplier_code),
    supplierProductCode: nullableStr(row.supplier_product_code),
    source: str(row.source, 'sem fonte'),
    detectedAt: nullableStr(row.detected_at),
    expiresAt: nullableStr(row.expires_at),
    daysRemaining: nullableNum(row.days_remaining),
    isActive: row.is_active === true,
    isHighlighted: row.is_highlighted === true,
    notes: nullableStr(row.notes),
    primaryImageUrl: nullableStr(row.primary_image_url),
    salePrice: num(row.sale_price),
    stockQuantity: num(row.stock_quantity),
    totalCount: num(row.total_count),
  };
}

export function mapStats(row: Record<string, unknown> | undefined): NoveltyStats {
  return {
    total: num(row?.total),
    vigentes: num(row?.vigentes),
    destaquesVigentes: num(row?.destaques_vigentes),
    destaquesQualquer: num(row?.destaques_qualquer),
    expirando7d: num(row?.expirando_7d),
    inativas: num(row?.inativas),
    semImagem: num(row?.sem_imagem),
    semPreco: num(row?.sem_preco),
  };
}

export function mapSourceRow(row: Record<string, unknown>): NoveltySourceRow {
  return {
    source: str(row.source, 'sem fonte'),
    total: num(row.total),
    vigentes: num(row.vigentes),
    ultimaDeteccao: nullableStr(row.ultima_deteccao),
    diasSemNovidade: nullableNum(row.dias_sem_novidade),
  };
}

export function mapHealth(row: Record<string, unknown> | undefined): NoveltyHealth {
  return {
    frontendBadgeCount: num(row?.frontend_badge_count),
    dbPipelineCount: num(row?.db_pipeline_count),
    diff: num(row?.diff),
    totalRaw: num(row?.total_raw),
    stockout: num(row?.stockout),
    priceZero: num(row?.price_zero),
    noImage: num(row?.no_image),
    anonTruncate: num(row?.anon_truncate),
    authTruncate: num(row?.auth_truncate),
    checkedAt: nullableStr(row?.checked_at),
  };
}

/**
 * Fontes paradas: a última novidade detectada passou de `diasLimite` dias.
 * Medido: Ásia 156 dias, SPOT 177, 88brindes 178 — esteiras que secaram.
 */
export function staleSources(
  rows: NoveltySourceRow[] | undefined,
  diasLimite = 30,
): NoveltySourceRow[] {
  return (rows ?? [])
    .filter((r) => r.diasSemNovidade !== null && r.diasSemNovidade >= diasLimite)
    .sort((a, b) => (b.diasSemNovidade ?? 0) - (a.diasSemNovidade ?? 0));
}

export interface NoveltiesListFilters {
  status: NoveltyStatusFilter;
  source: string | null;
  search: string | null;
  page: number;
}

export function useNoveltiesPipeline(filters: NoveltiesListFilters) {
  return useQuery({
    queryKey: ['novidades-esteira', filters.status, filters.source, filters.search, filters.page],
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<NoveltyRow[]> => {
      const { data, error } = await untypedRpc('fn_novelties_pipeline_list', {
        p_source: filters.source,
        p_supplier: null,
        p_status: filters.status,
        p_search: filters.search,
        p_limit: NOVELTIES_PAGE_SIZE,
        p_offset: filters.page * NOVELTIES_PAGE_SIZE,
      });
      if (error) throw error;
      return rpcRows(data).map(mapNoveltyRow);
    },
  });
}

export function useNoveltiesStats() {
  return useQuery({
    queryKey: ['novidades-esteira-stats'],
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<NoveltyStats> => {
      const { data, error } = await untypedRpc('fn_novelties_pipeline_stats');
      if (error) throw error;
      return mapStats(rpcRows(data)[0]);
    },
  });
}

export function useNoveltiesBySource() {
  return useQuery({
    queryKey: ['novidades-esteira-fontes'],
    staleTime: 300_000,
    retry: 1,
    queryFn: async (): Promise<NoveltySourceRow[]> => {
      const { data, error } = await untypedRpc('fn_novelties_by_source');
      if (error) throw error;
      return rpcRows(data).map(mapSourceRow);
    },
  });
}

export function useNoveltyHealth() {
  return useQuery({
    queryKey: ['novidades-esteira-saude'],
    staleTime: 300_000,
    retry: 1,
    queryFn: async (): Promise<NoveltyHealth> => {
      const { data, error } = await untypedRpc('fn_novelty_health');
      if (error) throw error;
      return mapHealth(rpcRows(data)[0]);
    },
  });
}

export interface SetFlagsInput {
  noveltyId: string;
  isHighlighted?: boolean;
  isActive?: boolean;
  notes?: string;
}

/**
 * Única via de escrita da esteira. A RPC devolve
 * `{success:false, error}` quando o índice parcial `uq_pn_product_one_active`
 * barra a reativação (o produto já tem outra novidade ativa) — isso é regra de
 * negócio, não falha técnica, por isso vira toast de aviso.
 */
export function useNoveltySetFlags() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SetFlagsInput) => {
      const { data, error } = await untypedRpc('fn_novelty_set_flags', {
        p_novelty_id: input.noveltyId,
        p_is_highlighted: input.isHighlighted ?? null,
        p_is_active: input.isActive ?? null,
        p_notes: input.notes ?? null,
      });
      if (error) throw error;
      const result = isRecord(data) ? data : {};
      if (result.success !== true) {
        throw new RlsDeniedError(
          typeof result.error === 'string' ? result.error : 'Não foi possível alterar a novidade',
        );
      }
      return result;
    },
    onSuccess: () => {
      toast.success('Novidade atualizada');
      void queryClient.invalidateQueries({ queryKey: ['novidades-esteira'] });
      void queryClient.invalidateQueries({ queryKey: ['novidades-esteira-stats'] });
    },
    onError: (err: unknown) => {
      toast.error('Falha ao atualizar a novidade', { description: sanitizeError(err) });
    },
  });
}
