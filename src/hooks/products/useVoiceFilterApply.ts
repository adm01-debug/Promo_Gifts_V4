/**
 * Consome os filtros ditados por voz (ponte voiceFilterBridge) e aplica no
 * FilterState do catálogo, uma única vez por comando.
 *
 * Fica fora de useCatalogState porque aquele hook não é montável em teste
 * (src/hooks/__tests__/useCatalogState.unit.test.tsx está em describe.skip por
 * OOM do worker); aqui o comportamento é coberto de verdade.
 */
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { defaultFilters, type FilterState } from '@/components/filters/FilterPanel';
import { applyVoiceFilterPatch } from '@/lib/filters/voiceFilterPatch';
import { resolveVoiceNames } from '@/lib/filters/resolveVoiceNames';
import { loadVoiceNameCatalog } from '@/lib/filters/loadVoiceNameCatalog';
import { logger } from '@/lib/logger';
import { useVoiceFilterBridge } from '@/stores/voiceFilterBridge';

interface VoiceFilterApplyOptions {
  /** Limpeza completa da tela (filtros, busca e URL); sem ela, só o FilterState. */
  onClear?: () => void;
  /** Categoria ou material ditado que não existe no cadastro vira busca por texto. */
  onUnmatched?: (term: string) => void;
}

const appendOnce = (values: string[], value: string | undefined) =>
  !value || values.includes(value) ? values : [...values, value];

export function useVoiceFilterApply(
  setFilters: Dispatch<SetStateAction<FilterState>>,
  options: VoiceFilterApplyOptions = {},
) {
  const pendingFilters = useVoiceFilterBridge((s) => s.pendingFilters);
  const consumeFilters = useVoiceFilterBridge((s) => s.consumeFilters);
  const pendingReset = useVoiceFilterBridge((s) => s.pendingReset);
  const consumeReset = useVoiceFilterBridge((s) => s.consumeReset);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!pendingFilters) return;
    const { category, material, ...rest } = pendingFilters;
    setFilters((prev) => applyVoiceFilterPatch(prev, rest));
    consumeFilters();
    if (!category && !material) return;
    const spoken = { category, material };
    loadVoiceNameCatalog()
      .then((catalog) => resolveVoiceNames(spoken, catalog))
      .catch((error: unknown) => {
        logger.warn('[voz] cadastro de categorias/materiais indisponível', error);
        return resolveVoiceNames(spoken, {
          categories: [],
          materialGroups: [],
          materialTypes: [],
        });
      })
      .then(({ categoryId, materialGroup, materialType, unmatched }) => {
        setFilters((prev) => ({
          ...prev,
          categories: appendOnce(prev.categories, categoryId),
          materialGroups: appendOnce(prev.materialGroups, materialGroup),
          materialTypes: appendOnce(prev.materialTypes, materialType),
        }));
        if (unmatched.length > 0) optionsRef.current.onUnmatched?.(unmatched.join(' '));
      })
      .catch((error: unknown) => logger.error('[voz] filtro ditado não aplicado', error));
  }, [pendingFilters, consumeFilters, setFilters]);

  // "Limpar" zera o FilterState inteiro — cor, categoria, material, faixa de
  // preço, estoque, kit, gênero, público-alvo. O handler de 'clear' em
  // useGlobalSearch.ts limpava só o TEXTO da busca, então quem ditava "limpar
  // os filtros" via o catálogo continuar filtrado.
  useEffect(() => {
    if (!pendingReset) return;
    if (optionsRef.current.onClear) optionsRef.current.onClear();
    else setFilters(defaultFilters);
    consumeReset();
  }, [pendingReset, consumeReset, setFilters]);
}
