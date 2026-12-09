import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import { PACKAGING_COVERAGE_KEY } from './usePackagingCoverage';

/**
 * Ferramentas de admin da area de embalagens (/admin/embalagens/ferramentas).
 * Cada hook liga uma funcao do banco que nenhuma tela chamava:
 *  - fn_count_products_by_packing   -> recorte por classificacao de embalagem
 *  - fn_best_packaging_price        -> melhores precos de fornecedor (custo!)
 *  - fn_admin_discover_packagings   -> recalcula compatibilidades (so admin+)
 */

// ---------------------------------------------------------------------------
// Produtos por classificacao de embalagem
// ---------------------------------------------------------------------------
export interface PackingClassCount {
  packing_type: string;
  total: number;
  percentage: number;
}

export const PACKING_COUNT_KEY = ['packaging-count-by-packing'] as const;

export function useProductsByPackingClass() {
  return useQuery({
    queryKey: PACKING_COUNT_KEY,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<PackingClassCount[]> => {
      const { data, error } = await supabase.rpc('fn_count_products_by_packing');
      if (error) throw error;
      return (data ?? []).map((row) => ({
        packing_type: row.packing_type,
        total: Number(row.total),
        percentage: Number(row.percentage),
      }));
    },
  });
}

// ---------------------------------------------------------------------------
// Melhor preco de fornecedor por embalagem e quantidade
// ---------------------------------------------------------------------------
export interface SupplierPackagingPrice {
  supplier_id: string;
  supplier_name: string;
  unit_price: number;
  total_price: number;
  lead_time_days: number | null;
}

export function useBestPackagingPrice(
  packagingId: string | null,
  quantity: number,
  enabled = true,
) {
  return useQuery({
    queryKey: ['best-packaging-price', packagingId, quantity] as const,
    enabled: !!packagingId && enabled && Number.isInteger(quantity) && quantity > 0,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
    queryFn: async (): Promise<SupplierPackagingPrice[]> => {
      const { data, error } = await supabase.rpc('fn_best_packaging_price', {
        p_packaging_id: packagingId!,
        p_quantity: quantity,
      });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        supplier_id: row.supplier_id,
        supplier_name: row.supplier_name,
        unit_price: Number(row.unit_price),
        total_price: Number(row.total_price),
        lead_time_days: row.lead_time_days ?? null,
      }));
    },
  });
}

// ---------------------------------------------------------------------------
// Calcular compatibilidades produto x embalagem (admin)
// ---------------------------------------------------------------------------
export type DiscoverMinFit = 'good' | 'loose' | 'tight';
export type DiscoverProfile = 'bottles' | 'default' | 'fragile' | 'precision';

export interface DiscoverPackagingsArgs {
  minFitRating: DiscoverMinFit;
  configType: DiscoverProfile;
  onlyMissing: boolean;
}

export interface DiscoverPackagingsResult {
  inserted: number;
  ranked: number;
  limits_mm: { min: number; tight: number; good: number; max: number } | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function parseDiscoverResult(raw: unknown): DiscoverPackagingsResult {
  const obj = isRecord(raw) ? raw : {};
  const limits = isRecord(obj.limits_mm) ? obj.limits_mm : null;
export function parseDiscoverResult(raw: unknown): DiscoverPackagingsResult {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const limits = obj.limits_mm as Record<string, unknown> | null | undefined;
  return {
    inserted: Number(obj.inserted ?? 0),
    ranked: Number(obj.ranked ?? 0),
    limits_mm: limits
      ? {
          min: Number(limits.min),
          tight: Number(limits.tight),
          good: Number(limits.good),
          max: Number(limits.max),
        }
      : null,
  };
}

export function useDiscoverPackagings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: DiscoverPackagingsArgs): Promise<DiscoverPackagingsResult> => {
      const { data, error } = await untypedRpc('fn_admin_discover_packagings', {
        p_min_fit_rating: args.minFitRating,
        p_config_type: args.configType,
        p_only_missing: args.onlyMissing,
      });
      if (error) throw error;
      return parseDiscoverResult(data);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PACKAGING_COVERAGE_KEY });
      void queryClient.invalidateQueries({ queryKey: ['packaging-gaps'] });
      void queryClient.invalidateQueries({ queryKey: ['compatible-packagings'] });
    },
  });
}
