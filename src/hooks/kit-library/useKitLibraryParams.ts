/**
 * Busca, aba, filtros, visão e página da biblioteca de kits na URL: recarregar ou
 * voltar do kit aberto devolve a mesma lista.
 */
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { SortOption } from '@/components/kit-library/KitLibraryFilters';

export type KitLibraryTab = 'favorites' | 'mine' | 'shared' | 'suggested';
export type KitStatusFilter = 'all' | 'archived' | 'draft' | 'ready';
export type LibraryView = 'grid' | 'list';

const TABS: readonly KitLibraryTab[] = ['favorites', 'mine', 'shared', 'suggested'];
const STATUSES: readonly KitStatusFilter[] = ['all', 'archived', 'draft', 'ready'];
const SORTS: readonly SortOption[] = [
  'last-used',
  'name-asc',
  'price-desc',
  'recent',
  'usage-desc',
];

const pick = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

export function useKitLibraryParams() {
  const [params, setParams] = useSearchParams();

  /** Mudar qualquer filtro volta para a primeira página. */
  const update = useCallback(
    (key: string, value: string | null) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value) next.set(key, value);
          else next.delete(key);
          if (key !== 'page' && key !== 'view') next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const page = Number(params.get('page'));

  return {
    search: params.get('q') ?? '',
    tab: pick(TABS, params.get('tab'), 'mine'),
    statusFilter: pick(STATUSES, params.get('status'), 'all'),
    sort: pick(SORTS, params.get('sort'), 'recent'),
    selectedTag: params.get('tag'),
    selectedColor: params.get('color'),
    selectedCategory: params.get('category'),
    view: params.get('view') === 'list' ? 'list' : 'grid',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    setSearch: (value: string) => update('q', value),
    setTab: (value: KitLibraryTab) => update('tab', value === 'mine' ? null : value),
    setStatusFilter: (value: KitStatusFilter) => update('status', value === 'all' ? null : value),
    setSort: (value: SortOption) => update('sort', value === 'recent' ? null : value),
    setSelectedTag: (value: string | null) => update('tag', value),
    setSelectedColor: (value: string | null) => update('color', value),
    setSelectedCategory: (value: string | null) => update('category', value),
    setView: (value: LibraryView) => update('view', value === 'grid' ? null : value),
    setPage: (value: number) => update('page', value > 1 ? String(value) : null),
  } as const;
}
