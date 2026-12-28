import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { normalizeFilters, serializeFilters } from '@/lib/stock/saved-views';
import { useRuptureViewSync } from '../useRuptureViewSync';

const order = ['RUPTURA', 'CRÍTICO', 'ALERTA'] as const;

describe('visões salvas do Estoque', () => {
  it('guardam níveis e fornecedor da tabela de risco', () => {
    const saved = serializeFilters({ activeLevel: null, levels: ['ALERTA'], supplierId: 's1' });

    expect(normalizeFilters(saved)).toEqual({
      activeLevel: null,
      levels: ['ALERTA'],
      supplierId: 's1',
    });
    expect(normalizeFilters({ activeLevel: 'CRÍTICO' })).toEqual({ activeLevel: 'CRÍTICO' });
  });

  it('aplicar a visão muda a tabela, e a tabela informa o que está marcado', () => {
    const setActiveLevels = vi.fn();
    const setSupplierFilter = vi.fn();
    const onFiltersChange = vi.fn();
    const activeLevels = new Set<(typeof order)[number]>(['RUPTURA']);
    const applied = { levels: ['ALERTA'], supplierId: 's1' };

    renderHook(() =>
      useRuptureViewSync({
        order,
        activeLevels,
        setActiveLevels,
        supplierFilter: 'all',
        setSupplierFilter,
        applied,
        onFiltersChange,
      }),
    );

    expect(setActiveLevels).toHaveBeenCalledWith(new Set(['ALERTA']));
    expect(setSupplierFilter).toHaveBeenCalledWith('s1');
    expect(onFiltersChange).toHaveBeenCalledWith({ levels: ['RUPTURA'], supplierId: undefined });
  });
});
