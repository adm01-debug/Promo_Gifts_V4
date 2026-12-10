/**
 * Frescor do PREÇO DE CUSTO (compra), lido de `public.v_compras_catalogo`.
 *
 * A tela /admin/validade-precos configurava a janela de validade (30/60/90
 * dias) sem mostrar a consequência: nenhuma tela, hook ou edge function lia
 * `v_compras_catalogo`, `v_compras_precos_variante` ou `v_compras_precos_faixa`.
 * Sem isso o comprador não enxerga de qual fornecedor vem cada SKU, qual o
 * custo, o MOQ, o lead time — nem quantos custos já passaram da validade.
 *
 * A view agrega variante × fornecedor e já tem GRANT de SELECT para
 * `authenticated` (e nenhum para `anon`), então a leitura é só de front.
 *
 * Contagens saem com `countMode: 'exact'` e `limit: 1`: o volume (≈21 mil
 * linhas) não pode descer para o navegador só para somar.
 */
import { useQuery } from '@tanstack/react-query';

import { dbInvoke } from '@/lib/db/postgrest';

/** Colunas da fila de custos vencidos. */
const STALE_SELECT =
  'pim_product_id, pim_variant_id, sku, sku_promo, name, supplier_name, supplier_reference, ' +
  'cost_price, sale_price, min_order_quantity, min_order_value, lead_time_days, stock_quantity, ' +
  'is_stockout, price_updated_at, price_verified_at, price_freshness_threshold_days';

export interface CostPriceCoverage {
  /** Linhas variante × fornecedor na view. */
  total: number;
  /** Custos com data anterior ao corte da validade. */
  vencidos: number;
  /** Custos sem `price_updated_at` — não é possível dizer a idade. */
  semData: number;
  /** Nunca passaram por conferência (`price_verified_at` nulo). */
  nuncaConferidos: number;
  /** Fornecedor marcou ruptura. */
  emRuptura: number;
  /** Sem custo cadastrado: não dá para calcular margem. */
  semCusto: number;
  /** Janela usada no corte, em dias. */
  thresholdDias: number;
}

export interface StaleCostRow {
  productId: string | null;
  variantId: string | null;
  sku: string | null;
  skuPromo: string | null;
  name: string | null;
  supplierName: string | null;
  supplierReference: string | null;
  costPrice: number | null;
  salePrice: number | null;
  minOrderQuantity: number | null;
  minOrderValue: number | null;
  leadTimeDays: number | null;
  stockQuantity: number | null;
  isStockout: boolean;
  priceUpdatedAt: string | null;
  priceVerifiedAt: string | null;
  thresholdDays: number | null;
}

interface RawRow {
  pim_product_id?: string | null;
  pim_variant_id?: string | null;
  sku?: string | null;
  sku_promo?: string | null;
  name?: string | null;
  supplier_name?: string | null;
  supplier_reference?: string | null;
  cost_price?: number | null;
  sale_price?: number | null;
  min_order_quantity?: number | null;
  min_order_value?: number | null;
  lead_time_days?: number | null;
  stock_quantity?: number | null;
  is_stockout?: boolean | null;
  price_updated_at?: string | null;
  price_verified_at?: string | null;
  price_freshness_threshold_days?: number | null;
}

/** Data de corte: tudo atualizado antes disso está fora da validade. */
export function cutoffIso(thresholdDias: number, agora: Date = new Date()): string {
  const dias = Number.isFinite(thresholdDias) && thresholdDias > 0 ? thresholdDias : 60;
  return new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString();
}

async function contar(filters: Record<string, unknown>): Promise<number> {
  const { count } = await dbInvoke<RawRow>({
    table: 'v_compras_catalogo',
    operation: 'select',
    select: 'pim_variant_id',
    filters,
    limit: 1,
    countMode: 'exact',
  });
  return count ?? 0;
}

export function useCostPriceCoverage(thresholdDias: number) {
  return useQuery({
    queryKey: ['cost-price-freshness', 'coverage', thresholdDias],
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<CostPriceCoverage> => {
      const corte = cutoffIso(thresholdDias);
      const [total, vencidos, semData, nuncaConferidos, emRuptura, semCusto] = await Promise.all([
        contar({}),
        contar({ price_updated_at: { op: 'lt', value: corte } }),
        contar({ price_updated_at: null }),
        contar({ price_verified_at: null }),
        contar({ is_stockout: true }),
        contar({ cost_price: null }),
      ]);
      return {
        total,
        vencidos,
        semData,
        nuncaConferidos,
        emRuptura,
        semCusto,
        thresholdDias,
      };
    },
  });
}

/**
 * Fila de ação: os custos mais antigos primeiro. `busca` casa por SKU ou nome
 * (prefixo, via `_search` do postgrest).
 */
export function useStaleCostRows(thresholdDias: number, busca = '', limite = 50) {
  const termo = busca.trim();
  return useQuery({
    queryKey: ['cost-price-freshness', 'stale-rows', thresholdDias, termo, limite],
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<StaleCostRow[]> => {
      const filters: Record<string, unknown> = {
        price_updated_at: { op: 'lt', value: cutoffIso(thresholdDias) },
      };
      if (termo) filters._search = termo;

      const { records } = await dbInvoke<RawRow>({
        table: 'v_compras_catalogo',
        operation: 'select',
        select: STALE_SELECT,
        filters,
        orderBy: { column: 'price_updated_at', ascending: true, nullsFirst: false },
        secondaryOrderBy: { column: 'pim_variant_id', ascending: true },
        limit: limite,
      });

      return (records ?? []).map((r) => ({
        productId: r.pim_product_id ?? null,
        variantId: r.pim_variant_id ?? null,
        sku: r.sku ?? null,
        skuPromo: r.sku_promo ?? null,
        name: r.name ?? null,
        supplierName: r.supplier_name ?? null,
        supplierReference: r.supplier_reference ?? null,
        costPrice: r.cost_price ?? null,
        salePrice: r.sale_price ?? null,
        minOrderQuantity: r.min_order_quantity ?? null,
        minOrderValue: r.min_order_value ?? null,
        leadTimeDays: r.lead_time_days ?? null,
        stockQuantity: r.stock_quantity ?? null,
        isStockout: r.is_stockout === true,
        priceUpdatedAt: r.price_updated_at ?? null,
        priceVerifiedAt: r.price_verified_at ?? null,
        thresholdDays: r.price_freshness_threshold_days ?? null,
      }));
    },
  });
}

/** Dias inteiros desde a última atualização do custo. */
export function idadeEmDias(iso: string | null, agora: Date = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.floor((agora.getTime() - t) / (24 * 60 * 60 * 1000));
}
