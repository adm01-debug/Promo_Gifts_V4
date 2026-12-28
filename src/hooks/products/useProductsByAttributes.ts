/**
 * Ids de produto que atendem aos filtros de especificação, pelos dados que já
 * existem: `v_products_public` (capacidade, térmico) e a visão de cadernos.
 * Mesmo desenho dos outros filtros do Super Filtro: Set para cruzar com a grade.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  countAttributeFilters,
  type AttributeFilters,
} from '@/components/filters/filter-panel/attributeFilters';
import { fetchAllPages } from '@/lib/db/fetch-all-pages';
import { logger } from '@/lib/logger';

async function capacityIds(filters: AttributeFilters): Promise<Set<string>> {
  const rows = await fetchAllPages<{ id: string | null }>((from, to) => {
    let query = supabase.from('v_products_public').select('id').eq('is_active', true);
    if (filters.capacityMinMl) query = query.gte('capacity_ml', filters.capacityMinMl);
    if (filters.capacityMaxMl) query = query.lte('capacity_ml', filters.capacityMaxMl);
    if (filters.isThermal) query = query.eq('is_thermal', true);
    return query.order('id', { ascending: true }).range(from, to);
  });
  return new Set(rows.flatMap((row) => (row.id ? [row.id] : [])));
}

async function notebookIds(filters: AttributeFilters): Promise<Set<string>> {
  const rows = await fetchAllPages<{ product_id: string | null }>((from, to) => {
    let query = supabase.from('vw_product_notebook_complete').select('product_id');
    if (filters.notebookMinSheets) query = query.gte('sheet_count', filters.notebookMinSheets);
    if (filters.notebookRulings?.length) query = query.in('ruling_name', filters.notebookRulings);
    if (filters.notebookPaperColors?.length) {
      query = query.in('paper_color_name', filters.notebookPaperColors);
    }
    if (filters.notebookPaperWeights?.length) {
      query = query.in('weight_gsm', filters.notebookPaperWeights.map(Number));
    }
    return query.order('product_id', { ascending: true }).range(from, to);
  });
  return new Set(rows.flatMap((row) => (row.product_id ? [row.product_id] : [])));
}

export async function fetchAttributeProductIds(filters: AttributeFilters): Promise<Set<string>> {
  const searches: Array<Promise<Set<string>>> = [];
  if (filters.capacityMinMl || filters.capacityMaxMl || filters.isThermal) {
    searches.push(capacityIds(filters));
  }
  if (
    filters.notebookMinSheets ||
    filters.notebookRulings?.length ||
    filters.notebookPaperColors?.length ||
    filters.notebookPaperWeights?.length
  ) {
    searches.push(notebookIds(filters));
  }
  const [first, ...others] = await Promise.all(searches);
  if (!first) return new Set();
  return new Set([...first].filter((id) => others.every((set) => set.has(id))));
}

interface Result {
  productIds: Set<string>;
  hasFilter: boolean;
  isLoading: boolean;
  error: unknown;
}

const NONE = new Set<string>();

function pickAttributeFilters(filters: AttributeFilters): AttributeFilters {
  return {
    capacityMinMl: filters.capacityMinMl,
    capacityMaxMl: filters.capacityMaxMl,
    isThermal: filters.isThermal,
    notebookMinSheets: filters.notebookMinSheets,
    notebookRulings: filters.notebookRulings,
    notebookPaperColors: filters.notebookPaperColors,
    notebookPaperWeights: filters.notebookPaperWeights,
  };
}

export function useProductsByAttributes(filters: AttributeFilters = {}): Result {
  const hasFilter = countAttributeFilters(filters) > 0;
  // O objeto de filtros muda a cada render; a chave em texto só muda quando um valor muda.
  const key = hasFilter ? JSON.stringify(pickAttributeFilters(filters)) : '';
  const [state, setState] = useState({ key: '', ids: NONE, error: null as unknown });

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const current: AttributeFilters = JSON.parse(key);
    fetchAttributeProductIds(current).then(
      (ids) => alive && setState({ key, ids, error: null }),
      (error: unknown) => {
        logger.error('[useProductsByAttributes] consulta falhou', error);
        if (alive) setState({ key, ids: NONE, error });
      },
    );
    return () => {
      alive = false;
    };
  }, [key]);

  const ready = state.key === key;
  return {
    productIds: hasFilter && ready ? state.ids : NONE,
    hasFilter,
    isLoading: hasFilter && !ready,
    error: hasFilter && ready ? state.error : null,
  };
}
