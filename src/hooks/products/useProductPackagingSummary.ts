import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useProductPackagingSummary — embalagens inclusas e compatíveis de um produto.
 *
 * Lê `fn_get_product_packaging_summary(p_product_id)` (STABLE, SECURITY INVOKER). O preço
 * unitário vem de `supplier_packagings`, que só usuário logado lê; sem sessão o campo vem null.
 * A RPC devolve `{ error: 'Produto não encontrado' }` quando o produto não existe: vira erro.
 */
export type FitRating = 'good' | 'loose' | 'tight';

export interface IncludedPackaging {
  id: string;
  name: string | null;
  material: string | null;
  color: string | null;
  can_customize: boolean;
  can_disable: boolean;
  has_cradle: boolean;
  dims_internal: { h: number | null; w: number | null; l: number | null } | null;
  areas_count: number;
  techniques: string[];
}

export interface CompatiblePackaging {
  packaging_id: string;
  sku: string | null;
  name: string | null;
  fit_rating: FitRating | null;
  gap_min_mm: number | null;
  recommended: boolean;
  same_supplier: boolean;
  supplier: string | null;
  price: number | null;
}

export interface ProductPackagingSummary {
  included: IncludedPackaging[];
  compatible: CompatiblePackaging[];
  has_packaging: boolean;
  has_options: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function fit(v: unknown): FitRating | null {
  return v === 'tight' || v === 'good' || v === 'loose' ? v : null;
}

export function parseProductPackagingSummary(raw: unknown): ProductPackagingSummary {
  if (!isRecord(raw)) throw new Error('Resposta inesperada do servidor.');
  if (typeof raw.error === 'string') throw new Error(raw.error);

  const included = (Array.isArray(raw.included) ? raw.included : [])
    .filter(isRecord)
    .map((i): IncludedPackaging => {
      const d = isRecord(i.dims_internal) ? i.dims_internal : null;
      return {
        id: str(i.id) ?? '',
        name: str(i.name),
        material: str(i.material),
        color: str(i.color),
        can_customize: i.can_customize === true,
        can_disable: i.can_disable === true,
        has_cradle: i.has_cradle === true,
        dims_internal: d ? { h: num(d.h), w: num(d.w), l: num(d.l) } : null,
        areas_count: num(i.areas_count) ?? 0,
        techniques: Array.isArray(i.techniques)
          ? i.techniques.filter((t): t is string => typeof t === 'string')
          : [],
      };
    });

  const compatible = (Array.isArray(raw.compatible) ? raw.compatible : [])
    .filter(isRecord)
    .map((c): CompatiblePackaging => ({
      packaging_id: str(c.packaging_id) ?? '',
      sku: str(c.sku),
      name: str(c.name),
      fit_rating: fit(c.fit_rating),
      gap_min_mm: num(c.gap_min_mm),
      recommended: c.recommended === true,
      same_supplier: c.same_supplier === true,
      supplier: str(c.supplier),
      price: num(c.price),
    }));

  return {
    included,
    compatible,
    has_packaging: raw.has_packaging === true,
    has_options: raw.has_options === true,
  };
}

export const PRODUCT_PACKAGING_SUMMARY_KEY = 'product-packaging-summary';

export function useProductPackagingSummary(productId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [PRODUCT_PACKAGING_SUMMARY_KEY, productId ?? null] as const,
    enabled: !!productId && enabled,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
    queryFn: async (): Promise<ProductPackagingSummary> => {
      const { data, error } = await supabase.rpc('fn_get_product_packaging_summary', {
        p_product_id: productId!,
      });
      if (error) throw error;
      return parseProductPackagingSummary(data);
    },
  });
}
