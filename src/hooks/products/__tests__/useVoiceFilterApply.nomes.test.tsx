import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultFilters, type FilterState } from '@/components/filters/FilterPanel';
import { resolveVoiceNames } from '@/lib/filters/resolveVoiceNames';
import { useVoiceFilterBridge } from '@/stores/voiceFilterBridge';
import { useVoiceFilterApply } from '../useVoiceFilterApply';

const catalogo = {
  categories: [{ id: 'cat-1', name: 'Canetas' }],
  materialGroups: [{ slug: 'metal', name: 'Metal' }],
  materialTypes: [{ slug: 'plastico-abs', name: 'Plástico ABS' }],
};

vi.mock('@/lib/filters/loadVoiceNameCatalog', () => ({
  loadVoiceNameCatalog: vi.fn(async () => catalogo),
}));

describe('resolveVoiceNames', () => {
  it('troca o nome ditado pelo id/slug e devolve o que não existe', () => {
    expect(resolveVoiceNames({ category: 'caneta', material: 'plastico abs' }, catalogo)).toEqual({
      categoryId: 'cat-1',
      materialType: 'plastico-abs',
      unmatched: [],
    });
    expect(resolveVoiceNames({ material: 'ouro' }, catalogo).unmatched).toEqual(['ouro']);
  });
});

describe('useVoiceFilterApply', () => {
  beforeEach(() => useVoiceFilterBridge.setState({ pendingFilters: null, pendingReset: false }));

  function montar(options: Parameters<typeof useVoiceFilterApply>[1] = {}) {
    return renderHook(() => {
      const [filters, setFilters] = useState<FilterState>(defaultFilters);
      useVoiceFilterApply(setFilters, options);
      return filters;
    });
  }

  it('categoria e material ditados restringem pelos identificadores', async () => {
    const onUnmatched = vi.fn();
    const { result } = montar({ onUnmatched });

    act(() =>
      useVoiceFilterBridge.getState().requestFilters({ category: 'Canetas', material: 'metal' }),
    );

    await waitFor(() => expect(result.current.categories).toEqual(['cat-1']));
    expect(result.current.materialGroups).toEqual(['metal']);
    expect(result.current.materiais).toEqual([]);
    expect(onUnmatched).not.toHaveBeenCalled();
  });

  it('o que não existe no cadastro vira busca por texto, sem zerar a grade', async () => {
    const onUnmatched = vi.fn();
    const { result } = montar({ onUnmatched });

    act(() => useVoiceFilterBridge.getState().requestFilters({ category: 'foguetes' }));

    await waitFor(() => expect(onUnmatched).toHaveBeenCalledWith('foguetes'));
    expect(result.current.categories).toEqual([]);
  });

  it('"limpar" usa a limpeza completa da tela', () => {
    const onClear = vi.fn();
    montar({ onClear });

    act(() => useVoiceFilterBridge.getState().requestReset());

    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
