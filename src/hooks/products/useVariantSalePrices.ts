import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dbInvoke } from '@/lib/db/postgrest';
import {
  buildSupplierCostTiers,
  SUPPLIER_COST_TIER_COUNT,
  type SupplierCostTier,
  type SupplierTierSource,
} from '@/lib/pricing/supplierCostTier';
import type { GoldVariantSalePricesRow } from '@/integrations/supabase/gold-relations';

/**
 * Faixas de pre?o de VENDA por variante (o que o vendedor cobra), sem custo.
 *
 * Fonte: `v_variant_sale_prices_public` ? a vers?o sem `cost_price_*` e sem
 * `markup_percent`. A `vw_variant_sale_prices` (com custo) ? s? para supervisor+,
 * e o vendedor n?o deve ver custo de fornecedor pela tela de or?amento.
 *
 * DD-134 (08/12/2026): cada faixa traz a quantidade m?nima e o pre?o daquela
 * tiragem; a faixa ? escolhida por `selectSupplierCostTier`, que devolve
 * "a confirmar" quando a quantidade fica abaixo da primeira ? nunca cai para
 * o pre?o de outra tiragem em sil?ncio.
 */
export interface VariantSalePrices {
  /** Menor pre?o de venda unit?rio entre as faixas conhecidas (null se n?o h? faixa). */
  minSalePrice: number | null;
  /** Pre?o da primeira faixa (a menor tiragem conhecida). */
  baseSalePrice: number | null;
  /** Quantidade m?nima da primeira faixa. */
  baseMinQty: number | null;
  tiers: SupplierCostTier[];
}

const EMPTY: VariantSalePrices = {
  minSalePrice: null,
  baseSalePrice: null,
  baseMinQty: null,
  tiers: [],
};

type SalePriceRow = GoldVariantSalePricesRow;

function toPrices(row: SalePriceRow | undefined): VariantSalePrices {
  if (!row) return EMPTY;
  // A view exp?e sale_price_N (pre?o) e min_qty_N (tiragem); buildSupplierCostTiers
  // l? o par (cost_price_N, min_qty_N), ent?o remapeamos pre?o -> cost na entrada.
  const asTiers: SupplierTierSource = {
    cost_price_1: row.sale_price_1,
    cost_price_2: row.sale_price_2,
    cost_price_3: row.sale_price_3,
    cost_price_4: row.sale_price_4,
    cost_price_5: row.sale_price_5,
    min_qty_1: row.min_qty_1,
    min_qty_2: row.min_qty_2,
    min_qty_3: row.min_qty_3,
    min_qty_4: row.min_qty_4,
    min_qty_5: row.min_qty_5,
  };
  const tiers = buildSupplierCostTiers(asTiers).slice(0, SUPPLIER_COST_TIER_COUNT);
  if (tiers.length === 0) return EMPTY;
  const minSalePrice = tiers.reduce((min, t) => (t.cost < min ? t.cost : min), tiers[0].cost);
  return {
    minSalePrice,
    baseSalePrice: tiers[0].cost,
    baseMinQty: tiers[0].minQty,
    tiers,
  };
}

const SELECT_COLS =
  'sale_price_1,sale_price_2,sale_price_3,sale_price_4,sale_price_5,min_qty_1,min_qty_2,min_qty_3,min_qty_4,min_qty_5';

/**
 * Pre?o de venda de todas as variantes ativas de um produto, indexado por `variant_id`.
 * Uma consulta s? para o produto inteiro (a lista de cores abre com N variantes).
 */
export function useVariantSalePrices(productId: string | undefined) {
  const query = useQuery({
    queryKey: ['variant-sale-prices', productId],
    enabled: Boolean(productId),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Record<string, VariantSalePrices>> => {
      if (!productId) return {};
      const result = await dbInvoke<SalePriceRow & { variant_id: string }>({
        table: 'v_variant_sale_prices_public',
        operation: 'select',
        select: `variant_id,${SELECT_COLS}`,
        filters: { product_id: productId },
        limit: 500,
      });
      const byVariant: Record<string, VariantSalePrices> = {};
      for (const row of result.records) {
        byVariant[row.variant_id] = toPrices(row);
      }
      return byVariant;
    },
  });

  const prices = query.data;
  return useMemo(
    () => ({
      prices: prices ?? {},
      isLoading: query.isLoading,
      isError: query.isError,
    }),
    [prices, query.isLoading, query.isError],
  );
}
