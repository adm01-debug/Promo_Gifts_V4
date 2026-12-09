/**
 * useSpotCustomizationStatus — estado do pipeline do preço de gravação da Spot
 * (bronze `supplier_customization_raw` / `supplier_customization_options_raw` →
 * gold `product_customization_prices`) via RPC de admin
 * `fn_admin_spot_customization_status` (as tabelas bronze não têm GRANT para authenticated).
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { useAuth } from '@/contexts/AuthContext';

/** Frescor (spec): alerta se o bronze ficar parado mais de 14 dias. */
export const SPOT_CUSTOMIZATION_STALE_DAYS = 14;

export interface SpotCustomizationStatus {
  raw_by_status: Record<string, number>;
  raw_last_updated_at: string | null;
  raw_age_days: number | null;
  options_raw_count: number;
  options_raw_last_imported_at: string | null;
  prices_count: number;
  prices_last_updated_at: string | null;
}

export const isSpotCustomizationStale = (s: Pick<SpotCustomizationStatus, 'raw_age_days'>) =>
  s.raw_age_days === null || s.raw_age_days > SPOT_CUSTOMIZATION_STALE_DAYS;

export function useSpotCustomizationStatus() {
  const { rolesLoaded, isAdmin } = useAuth();
  return useQuery<SpotCustomizationStatus>({
    queryKey: ['spot-customization-status'],
    enabled: rolesLoaded && Boolean(isAdmin),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await untypedRpc('fn_admin_spot_customization_status');
      if (error) throw error;
      const s: Partial<SpotCustomizationStatus> = data && typeof data === 'object' ? data : {};
      const s = (data ?? {}) as Partial<SpotCustomizationStatus>;
      return {
        raw_by_status: s.raw_by_status ?? {},
        raw_last_updated_at: s.raw_last_updated_at ?? null,
        raw_age_days: s.raw_age_days ?? null,
        options_raw_count: s.options_raw_count ?? 0,
        options_raw_last_imported_at: s.options_raw_last_imported_at ?? null,
        prices_count: s.prices_count ?? 0,
        prices_last_updated_at: s.prices_last_updated_at ?? null,
      };
    },
  });
}
