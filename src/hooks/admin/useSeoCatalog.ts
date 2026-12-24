/**
 * Estado de SEO do catálogo.
 *
 * As views `public.vw_seo_dashboard` e `public.vw_products_seo_status` são
 * `security_invoker = true` e não têm SELECT para `authenticated` (42501:
 * permission denied for view). A leitura passa pelas RPCs SECURITY DEFINER
 * criadas em `supabase/migrations/20261206163000_fix_seo_score_e_rpcs.sql`,
 * que travam o acesso em `is_admin_or_above` dentro da própria função.
 */
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export type SeoStatusCode = 'bom' | 'otimo' | 'outro' | 'regular' | 'ruim';

export interface SeoDashboardRow {
  entidade: string;
  total: number;
  pctSlug: number;
  pctMetaTitle: number;
  pctMetaDescription: number;
  pctAiTitle: number;
  pctAiSummary: number;
  pctSchemaJson: number;
  scoreMedio: number;
  distribuicao: string;
}

export interface SeoProductRow {
  id: string;
  name: string;
  sku: string | null;
  slug: string | null;
  supplierName: string | null;
  seoScore: number;
  seoStatus: string;
  statusCode: SeoStatusCode;
  hasMetaTitle: boolean;
  hasMetaDescription: boolean;
  hasGoodDescription: boolean;
  hasSchemaJson: boolean;
  metaTitleLength: number;
  metaDescriptionLength: number;
  descriptionLength: number;
  imageCount: number;
  imagesWithAlt: number;
  lastAuditAt: string | null;
  totalCount: number;
}

export const SEO_STATUS_LABEL: Record<SeoStatusCode, string> = {
  otimo: 'Ótimo',
  bom: 'Bom',
  regular: 'Regular',
  ruim: 'Ruim',
  outro: 'Sem classificação',
};

export const SEO_PAGE_SIZE = 50;

const DASHBOARD_KEY = ['seo-catalogo', 'dashboard'] as const;

/** PostgREST devolve numeric/bigint como número ou string dependendo do tipo. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Linhas de RPC sem asserção de tipo (baseline `as <Tipo>`: tipar retorno de RPC). */
function rpcRows(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data) ? data.filter(isRecord) : [];
}

export function toNum(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/** As colunas has_* da view são emoji (✅/❌), não boolean. */
export function isCheck(value: unknown): boolean {
  return typeof value === 'string' && value.includes('✅');
}

export function normalizeStatusCode(value: unknown): SeoStatusCode {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (code === 'otimo' || code === 'bom' || code === 'regular' || code === 'ruim') return code;
  return 'outro';
}

export function mapDashboard(row: Record<string, unknown>): SeoDashboardRow {
  return {
    entidade: typeof row.entidade === 'string' ? row.entidade : '--',
    total: toNum(row.total),
    pctSlug: toNum(row.pct_com_slug),
    pctMetaTitle: toNum(row.pct_com_meta_title),
    pctMetaDescription: toNum(row.pct_com_meta_description),
    pctAiTitle: toNum(row.pct_com_ai_title),
    pctAiSummary: toNum(row.pct_com_ai_summary),
    pctSchemaJson: toNum(row.pct_com_schema_json),
    scoreMedio: toNum(row.score_medio),
    distribuicao: typeof row.distribuicao_scores === 'string' ? row.distribuicao_scores : '',
  };
}

export function mapProduct(row: Record<string, unknown>): SeoProductRow {
  return {
    id: String(row.id ?? ''),
    name: typeof row.name === 'string' ? row.name : 'Sem nome',
    sku: typeof row.sku === 'string' ? row.sku : null,
    slug: typeof row.slug === 'string' ? row.slug : null,
    supplierName: typeof row.supplier_name === 'string' ? row.supplier_name : null,
    seoScore: toNum(row.seo_score),
    seoStatus: typeof row.seo_status === 'string' ? row.seo_status : '',
    statusCode: normalizeStatusCode(row.seo_status_code),
    hasMetaTitle: isCheck(row.has_meta_title),
    hasMetaDescription: isCheck(row.has_meta_description),
    hasGoodDescription: isCheck(row.has_good_description),
    hasSchemaJson: isCheck(row.has_schema_json),
    metaTitleLength: toNum(row.meta_title_length),
    metaDescriptionLength: toNum(row.meta_description_length),
    descriptionLength: toNum(row.description_length),
    imageCount: toNum(row.image_count),
    imagesWithAlt: toNum(row.images_with_alt),
    lastAuditAt: typeof row.seo_last_audit_at === 'string' ? row.seo_last_audit_at : null,
    totalCount: toNum(row.total_count),
  };
}

/** O que falta neste produto, em ordem de peso no cálculo da nota. */
export function missingItems(product: SeoProductRow): string[] {
  const out: string[] = [];
  if (!product.hasGoodDescription) out.push('descrição curta demais');
  if (!product.hasMetaTitle) out.push('sem meta title');
  if (!product.hasMetaDescription) out.push('sem meta description');
  if (product.imageCount === 0) out.push('sem imagem');
  else if (product.imageCount < 5) out.push(`só ${product.imageCount} imagem(ns)`);
  if (product.imageCount > 0 && product.imagesWithAlt < product.imageCount)
    out.push('imagem sem texto alternativo');
  if (!product.hasSchemaJson) out.push('sem schema.org');
  return out;
}

export function useSeoDashboard() {
  return useQuery({
    queryKey: DASHBOARD_KEY,
    queryFn: async (): Promise<SeoDashboardRow[]> => {
      const { data, error } = await untypedRpc('fn_seo_dashboard');
      if (error) throw error;
      return rpcRows(data).map(mapDashboard);
    },
    staleTime: 120_000,
  });
}

export interface SeoProductsFilters {
  status: SeoStatusCode | null;
  search: string;
  page: number;
}

export function useSeoProducts(filters: SeoProductsFilters) {
  const { status, search, page } = filters;
  return useQuery({
    queryKey: ['seo-catalogo', 'produtos', status, search, page],
    queryFn: async (): Promise<SeoProductRow[]> => {
      const { data, error } = await untypedRpc('fn_seo_products_status', {
        p_status: status,
        p_search: search.trim() === '' ? null : search.trim(),
        p_limit: SEO_PAGE_SIZE,
        p_offset: page * SEO_PAGE_SIZE,
      });
      if (error) throw error;
      return rpcRows(data).map(mapProduct);
    },
    staleTime: 60_000,
  });
}

export function useSeoRecalc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) => {
      const { data, error } = await untypedRpc('fn_seo_recalc_product', {
        p_product_id: productId,
      });
      if (error) throw error;
      return data as { seo_score?: number; success?: boolean } | null;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['seo-catalogo'] });
    },
  });
}

/** Totais por classificação, para os KPIs do topo. */
export function useSeoCounters(rows: SeoProductRow[] | undefined) {
  return useMemo(() => {
    const list = rows ?? [];
    return {
      total: list[0]?.totalCount ?? 0,
      piorScore: list.length > 0 ? Math.min(...list.map((r) => r.seoScore)) : 0,
      semMetaTitle: list.filter((r) => !r.hasMetaTitle).length,
      semImagem: list.filter((r) => r.imageCount === 0).length,
    };
  }, [rows]);
}
