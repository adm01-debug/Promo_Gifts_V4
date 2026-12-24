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

/**
 * Idade em dias de uma data ISO. `null` quando a data nao existe (nunca houve
 * carga) ou e invalida — nos dois casos o pipeline nao esta entregando preco.
 */
export const idadeEmDias = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 86_400_000);
};

/** O bronze esta parado (ultimo lote velho ou inexistente). */
export const isSpotBronzeStale = (s: Pick<SpotCustomizationStatus, 'raw_age_days'>) =>
  s.raw_age_days === null || s.raw_age_days > SPOT_CUSTOMIZATION_STALE_DAYS;

/**
 * O pipeline esta parado. O alerta original olhava so o bronze: com o coletor
 * rodando, o bronze fica fresco todos os dias **mesmo quando a promocao para
 * gold falha**, e o card aparecia verde com o preco de gravacao congelado — que
 * e o que aconteceu de junho a dezembro/2026. O gold entra na conta.
 *
 * `prices_last_updated_at` e opcional para nao quebrar chamadas parciais.
 */
export const isSpotCustomizationStale = (
  s: Pick<SpotCustomizationStatus, 'raw_age_days'> & { prices_last_updated_at?: string | null },
) => {
  if (isSpotBronzeStale(s)) return true;
  if (s.prices_last_updated_at === undefined) return false;
  const goldDias = idadeEmDias(s.prices_last_updated_at);
  return goldDias === null || goldDias > SPOT_CUSTOMIZATION_STALE_DAYS;
};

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
