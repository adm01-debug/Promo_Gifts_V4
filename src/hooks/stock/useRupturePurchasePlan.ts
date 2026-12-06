/**
 * Plano de compra da ruptura: quanto dinheiro falta em cada fornecedor.
 *
 * `public.vw_rupture_gap_purchase` soma, por fornecedor × nível de alerta,
 * quantas unidades faltam e quanto isso custa. Nenhuma tela lia essa view (nem
 * `vw_rupture_confidence_audit`): a tela /estoque mostra item a item, nunca o
 * total por fornecedor.
 *
 * As views são `security_invoker = true` e leem `public.mv_stock_rupture_alert`,
 * onde `authenticated` NÃO tem SELECT (42501) — e o REVOKE foi deliberado. Por
 * isso a leitura passa pelas RPCs `SECURITY DEFINER` com guard `is_admin()`
 * criadas em `supabase/migrations/20261206180000_fn_rupture_plano_compra.sql`,
 * o mesmo padrão de `fn_ema_kpi_by_level`.
 *
 * Cuidado de leitura: o nível RUPTURA não tem sinal de demanda. O gap vem do
 * piso de EMA (0,01/dia), então vira ~1 unidade por SKU — 3.408 SKUs e apenas
 * 4.054 unidades na XBZ. Nunca somar RUPTURA com CRÍTICO/ALERTA num total único.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';

export type RuptureLevel = 'ALERTA' | 'ATENÇÃO' | 'CRÍTICO' | 'OK' | 'RUPTURA';

/** Níveis que têm sinal de demanda — os que viram dinheiro de verdade. */
export const LEVELS_COM_SINAL: RuptureLevel[] = ['CRÍTICO', 'ALERTA', 'ATENÇÃO'];

export const RUPTURE_ITEMS_PAGE_SIZE = 50;

export interface PurchasePlanRow {
  supplierId: string | null;
  supplierName: string;
  nivel: string;
  totalSkus: number;
  totalGapUnidades: number;
  valorCompra: number;
  piorCobertura: number;
  maiorEma: number;
  skusComAnomalia: number;
  avgScore: number;
  maxScore: number;
}

export interface ConfidenceRow {
  supplierName: string;
  nivel: string;
  confidenceLevel: string;
  totalVss: number;
  insuficiente: number;
  baixa: number;
  media: number;
  alta: number;
  pctAltaMedia: number;
}

export interface RuptureItemRow {
  vssId: string;
  variantId: string | null;
  supplierId: string | null;
  supplierName: string;
  supplierSku: string | null;
  nivel: string;
  prioridade: number;
  score: number;
  coberturaDias: number;
  leadTimeDias: number;
  emaDiaria: number;
  stockTotal: number;
  gapUnidades: number;
  valorEstoque: number;
  confidenceLevel: string;
  anomaliaSpike: boolean;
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

function str(value: unknown, fallback = '--'): string {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

export function mapPlanRow(row: Record<string, unknown>): PurchasePlanRow {
  return {
    supplierId: typeof row.supplier_id === 'string' ? row.supplier_id : null,
    supplierName: str(row.supplier_name, 'Sem fornecedor'),
    nivel: str(row.nivel_alerta),
    totalSkus: num(row.total_skus),
    totalGapUnidades: num(row.total_gap_unidades),
    valorCompra: num(row.valor_compra_estimado_r),
    piorCobertura: num(row.pior_cobertura_dias),
    maiorEma: num(row.maior_ema_diaria),
    skusComAnomalia: num(row.skus_com_anomalia),
    avgScore: num(row.avg_score),
    maxScore: num(row.max_score),
  };
}

export function mapConfidenceRow(row: Record<string, unknown>): ConfidenceRow {
  return {
    supplierName: str(row.supplier_name, 'Sem fornecedor'),
    nivel: str(row.nivel_alerta),
    confidenceLevel: str(row.confidence_level),
    totalVss: num(row.total_vss),
    insuficiente: num(row.insuficiente),
    baixa: num(row.baixa),
    media: num(row.media),
    alta: num(row.alta),
    pctAltaMedia: num(row.pct_confianca_alta_media),
  };
}

export function mapItemRow(row: Record<string, unknown>): RuptureItemRow {
  return {
    vssId: String(row.vss_id ?? ''),
    variantId: typeof row.variant_id === 'string' ? row.variant_id : null,
    supplierId: typeof row.supplier_id === 'string' ? row.supplier_id : null,
    supplierName: str(row.supplier_name, 'Sem fornecedor'),
    supplierSku: typeof row.supplier_sku === 'string' ? row.supplier_sku : null,
    nivel: str(row.nivel_alerta),
    prioridade: num(row.prioridade),
    score: num(row.score_composto),
    coberturaDias: num(row.cobertura_dias),
    leadTimeDias: num(row.lead_time_efetivo),
    emaDiaria: num(row.ema_diaria),
    stockTotal: num(row.stock_total),
    gapUnidades: num(row.gap_unidades),
    valorEstoque: num(row.valor_estoque_reais),
    confidenceLevel: str(row.confidence_level),
    anomaliaSpike: row.anomalia_spike === true,
  };
}

export interface LevelTotal {
  nivel: string;
  valorCompra: number;
  totalSkus: number;
  totalGapUnidades: number;
  fornecedores: number;
  /** RUPTURA não tem sinal de demanda: o gap é o piso de EMA, não uma previsão. */
  temSinalDeDemanda: boolean;
}

export function totalsByLevel(rows: PurchasePlanRow[]): LevelTotal[] {
  const mapa = new Map<string, LevelTotal>();
  for (const r of rows) {
    const atual = mapa.get(r.nivel) ?? {
      nivel: r.nivel,
      valorCompra: 0,
      totalSkus: 0,
      totalGapUnidades: 0,
      fornecedores: 0,
      temSinalDeDemanda: r.nivel !== 'RUPTURA',
    };
    atual.valorCompra += r.valorCompra;
    atual.totalSkus += r.totalSkus;
    atual.totalGapUnidades += r.totalGapUnidades;
    atual.fornecedores += 1;
    mapa.set(r.nivel, atual);
  }
  const ordem = ['CRÍTICO', 'ALERTA', 'ATENÇÃO', 'RUPTURA', 'OK'];
  return [...mapa.values()].sort((a, b) => {
    const ia = ordem.indexOf(a.nivel);
    const ib = ordem.indexOf(b.nivel);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

/** Fornecedores ordenados pelo dinheiro que exigem, sem misturar RUPTURA. */
export function supplierRanking(rows: PurchasePlanRow[]): PurchasePlanRow[] {
  return [...rows].sort((a, b) => {
    if (a.nivel === 'RUPTURA' && b.nivel !== 'RUPTURA') return 1;
    if (b.nivel === 'RUPTURA' && a.nivel !== 'RUPTURA') return -1;
    return b.valorCompra - a.valorCompra;
  });
}

export function usePurchasePlan() {
  return useQuery({
    queryKey: ['ruptura-plano-compra'],
    staleTime: 300_000,
    retry: 1,
    queryFn: async (): Promise<PurchasePlanRow[]> => {
      const { data, error } = await untypedRpc('fn_rupture_gap_purchase');
      if (error) throw error;
      return rpcRows(data).map(mapPlanRow);
    },
  });
}

export function useRuptureConfidenceAudit() {
  return useQuery({
    queryKey: ['ruptura-confianca'],
    staleTime: 300_000,
    retry: 1,
    queryFn: async (): Promise<ConfidenceRow[]> => {
      const { data, error } = await untypedRpc('fn_rupture_confidence_audit');
      if (error) throw error;
      return rpcRows(data).map(mapConfidenceRow);
    },
  });
}

/** Itens de um nível, pela RPC que já existia (`fn_rupture_by_level`). */
export function useRuptureItemsByLevel(nivel: string | null, page: number) {
  return useQuery({
    queryKey: ['ruptura-itens', nivel, page],
    enabled: nivel !== null && nivel !== '',
    staleTime: 300_000,
    retry: 1,
    queryFn: async (): Promise<RuptureItemRow[]> => {
      const { data, error } = await untypedRpc('fn_rupture_by_level', {
        p_nivel: nivel,
        p_limit: RUPTURE_ITEMS_PAGE_SIZE,
        p_offset: page * RUPTURE_ITEMS_PAGE_SIZE,
        p_preferred: true,
      });
      if (error) throw error;
      return rpcRows(data).map(mapItemRow);
    },
  });
}

/** Fornecedores com pior qualidade de sinal entre os que pedem mais dinheiro. */
export function useLowConfidenceSuppliers(rows: ConfidenceRow[] | undefined) {
  return useMemo(() => {
    const lista = (rows ?? []).filter(
      (r) => LEVELS_COM_SINAL.some((nivel) => nivel === r.nivel) && r.totalVss > 0,
    );
    return [...lista].sort((a, b) => a.pctAltaMedia - b.pctAltaMedia).slice(0, 5);
  }, [rows]);
}
