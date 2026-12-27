import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { RuptureLevel } from '@/hooks/stock/useRuptureAlerts';

export interface RuptureTableFilters {
  levels?: string[];
  supplierId?: string;
}

interface Options {
  order: readonly RuptureLevel[];
  activeLevels: ReadonlySet<RuptureLevel>;
  setActiveLevels: Dispatch<SetStateAction<Set<RuptureLevel>>>;
  supplierFilter: string;
  setSupplierFilter: Dispatch<SetStateAction<string>>;
  applied?: RuptureTableFilters | null;
  onFiltersChange?: (filters: RuptureTableFilters) => void;
}

/** Liga os filtros da tabela de risco às visões salvas do Estoque. */
export function useRuptureViewSync({
  order,
  activeLevels,
  setActiveLevels,
  supplierFilter,
  setSupplierFilter,
  applied,
  onFiltersChange,
}: Options) {
  useEffect(() => {
    if (!applied) return;
    const { levels, supplierId } = applied;
    if (levels) setActiveLevels(new Set(order.filter((level) => levels.includes(level))));
    setSupplierFilter(supplierId ?? 'all');
  }, [applied, order, setActiveLevels, setSupplierFilter]);

  useEffect(() => {
    onFiltersChange?.({
      levels: order.filter((level) => activeLevels.has(level)),
      supplierId: supplierFilter === 'all' ? undefined : supplierFilter,
    });
  }, [activeLevels, supplierFilter, order, onFiltersChange]);
}
