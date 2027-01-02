/**
 * useStockAvailability (E571)
 *
 * Por variante: marca CONSULTE do fornecedor (RPC `fn_variant_stock_consult`, migration 20270106110000)
 * e previsões de reposição das fontes ativas (`variant_supplier_sources`, 6 posições).
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';
import { untypedRpc } from '@/lib/supabase-untyped';
import type { ForecastSource } from '@/utils/stock-availability';

const STALE_MS = 5 * 60 * 1000;

/** `unsupported`: o banco ainda não tem a função; a tela segue mostrando só o número. */
export type StockConsultStatus = 'loading' | 'ready' | 'unsupported' | 'error';

async function fetchConsultIds(ids: string[]): Promise<string[] | null> {
  const { data, error } = await untypedRpc('fn_variant_stock_consult', { p_variant_ids: ids });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') return null;
    throw new Error(error.message);
  }
  if (!Array.isArray(data)) return [];
  return data.flatMap((row: unknown) =>
    row && typeof row === 'object' && 'variant_id' in row && typeof row.variant_id === 'string'
      ? [row.variant_id]
      : [],
  );
}

async function fetchForecasts(ids: string[]) {
  const { data, error } = await supabase
    .from('variant_supplier_sources')
    .select(
      'variant_id, is_active, next_date_1, next_quantity_1, next_date_2, next_quantity_2, next_date_3, next_quantity_3, next_date_4, next_quantity_4, next_date_5, next_quantity_5, next_date_6, next_quantity_6',
    )
    .in('variant_id', ids);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export function useStockAvailability(variantIds: readonly string[]) {
  const ids = useMemo(() => [...new Set(variantIds.filter(Boolean))].sort(), [variantIds]);
  const key = ids.join(',');
  const options = { enabled: ids.length > 0, staleTime: STALE_MS, refetchOnWindowFocus: false };

  const consult = useQuery({
    ...options,
    queryKey: ['products', 'stock-consult', key],
    queryFn: () => fetchConsultIds(ids),
  });
  const forecasts = useQuery({
    ...options,
    queryKey: ['products', 'stock-forecasts', key],
    queryFn: () => fetchForecasts(ids),
  });

  const consultIds = useMemo(() => new Set(consult.data ?? []), [consult.data]);
  const forecastsByVariant = useMemo(() => {
    const map = new Map<string, ForecastSource[]>();
    for (const row of forecasts.data ?? []) {
      if (!row.variant_id) continue;
      map.set(row.variant_id, [...(map.get(row.variant_id) ?? []), row]);
    }
    return map;
  }, [forecasts.data]);

  let consultStatus: StockConsultStatus = 'ready';
  if (ids.length > 0) {
    if (consult.isError) consultStatus = 'error';
    else if (consult.isLoading) consultStatus = 'loading';
    else if (consult.data === null) consultStatus = 'unsupported';
  }

  return {
    consultStatus,
    consultIds,
    forecastsByVariant,
    forecastsReady: forecasts.isSuccess,
    forecastsFailed: forecasts.isError,
  };
}
